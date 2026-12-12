# Read-only Windows hardware inventory for Wicked Code local inference.
# Emits one machine-readable line prefixed with HARDWARE_JSON:.
[CmdletBinding()]
param()
$ErrorActionPreference = "Stop"
if ($env:OS -ne "Windows_NT") { throw "Hardware detection currently supports Windows." }

$computer = Get-CimInstance Win32_ComputerSystem
$controllers = @(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue)
$adapters = @($controllers | ForEach-Object {
  [ordered]@{
    name = [string]$_.Name
    driverVersion = [string]$_.DriverVersion
    adapterRamBytes = if ($_.AdapterRAM) { [double]$_.AdapterRAM } else { $null }
  }
})
$vendor = "unknown"
if ($adapters.name -match "NVIDIA|GeForce|Quadro|RTX") { $vendor = "nvidia" }
elseif ($adapters.name -match "AMD|Radeon") { $vendor = "amd" }
elseif ($adapters.Count -gt 0) { $vendor = "intel" }

$systemRamGB = [math]::Round(([double]$computer.TotalPhysicalMemory / 1GB), 1)
$operatingSystem = Get-CimInstance Win32_OperatingSystem
$availableRamGB = [math]::Round(([double]$operatingSystem.FreePhysicalMemory * 1KB / 1GB), 2)
$vramGB = $null
$freeVramGB = $null
$freeVramSource = "unavailable"
$vramSource = "unavailable"
$gpuDevices = @()
$nvidiaSmi = Get-Command "nvidia-smi.exe" -ErrorAction SilentlyContinue
if ($vendor -eq "nvidia" -and $nvidiaSmi) {
  try {
    # Query every NVIDIA adapter, not only GPU 0. Per-device memory is kept
    # separate because llama.cpp may require explicit tensor-split settings
    # before multiple GPUs can share a model.
    $deviceLines = @(& $nvidiaSmi.Source --query-gpu=index,name,uuid,memory.total,memory.free,driver_version --format=csv,noheader,nounits 2>$null)
    if ($LASTEXITCODE -eq 0 -and $deviceLines.Count -gt 0) {
      $rows = @($deviceLines | ConvertFrom-Csv -Header @("index", "name", "uuid", "totalMB", "freeMB", "driverVersion"))
      foreach ($row in $rows) {
        $deviceIndex = 0
        $totalMB = 0.0
        $freeMB = 0.0
        if ([int]::TryParse([string]$row.index, [ref]$deviceIndex) -and
            [double]::TryParse(([string]$row.totalMB).Trim(), [ref]$totalMB) -and $totalMB -gt 0) {
          $deviceFreeGB = $null
          if ([double]::TryParse(([string]$row.freeMB).Trim(), [ref]$freeMB) -and $freeMB -ge 0) {
            $deviceFreeGB = [math]::Round(($freeMB / 1024), 2)
          }
          $gpuDevices += [ordered]@{
            index = $deviceIndex
            name = ([string]$row.name).Trim()
            uuid = ([string]$row.uuid).Trim()
            totalVramGB = [math]::Round(($totalMB / 1024), 2)
            freeVramGB = $deviceFreeGB
            driverVersion = ([string]$row.driverVersion).Trim()
            memorySource = "nvidia-smi"
          }
        }
      }
    }
  } catch {
    $gpuDevices = @()
  }
  if ($gpuDevices.Count -gt 0) {
    $vramGB = $gpuDevices[0].totalVramGB
    $vramSource = "nvidia-smi (primary adapter)"
    $freeVramGB = $gpuDevices[0].freeVramGB
    $freeVramSource = "nvidia-smi (primary adapter)"
  }
}
if ($gpuDevices.Count -eq 0) {
  foreach ($adapter in $adapters) {
    if ($adapter.name -match "AMD|Radeon|NVIDIA|GeForce|RTX") {
      $gpuDevices += [ordered]@{
        index = $gpuDevices.Count
        name = $adapter.name
        uuid = $null
        totalVramGB = if ($adapter.adapterRamBytes -gt 0 -and $adapter.adapterRamBytes -lt 3.8GB) { [math]::Round(($adapter.adapterRamBytes / 1GB), 2) } else { $null }
        freeVramGB = $null
        driverVersion = $adapter.driverVersion
        memorySource = "Windows WMI (limited; free VRAM unavailable)"
      }
    }
  }
}
if ($null -eq $vramGB) {
  # Win32_VideoController.AdapterRAM is a 32-bit field on many Windows builds;
  # values at or near 4 GiB are therefore not trusted as total VRAM.
  $candidate = $adapters | Where-Object { $_.name -match "AMD|Radeon|NVIDIA|GeForce|RTX" } | Select-Object -First 1
  if ($candidate -and $candidate.adapterRamBytes -gt 0 -and $candidate.adapterRamBytes -lt 3.8GB) {
    $vramGB = [math]::Round(($candidate.adapterRamBytes / 1GB), 1)
    $vramSource = "Windows WMI (may vary by driver)"
  }
}

$result = [ordered]@{
  platform = "windows"
  gpuVendor = $vendor
  gpuAdapters = $adapters
  vramGB = $vramGB
  vramSource = $vramSource
  freeVramGB = $freeVramGB
  freeVramSource = $freeVramSource
  gpuDevices = $gpuDevices
  gpuDeviceCount = $gpuDevices.Count
  systemRamGB = $systemRamGB
  availableRamGB = $availableRamGB
  computerName = [string]$computer.Model
  detectedAt = (Get-Date).ToUniversalTime().ToString("o")
}
$json = $result | ConvertTo-Json -Depth 5 -Compress
Write-Output "HARDWARE_JSON:$json"
