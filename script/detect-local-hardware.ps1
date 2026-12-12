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
$nvidiaSmi = Get-Command "nvidia-smi.exe" -ErrorAction SilentlyContinue
if ($vendor -eq "nvidia" -and $nvidiaSmi) {
  $memoryText = & $nvidiaSmi.Source --query-gpu=memory.total,memory.free --format=csv,noheader,nounits 2>$null | Select-Object -First 1
  $memoryValues = ([string]$memoryText).Split(",") | ForEach-Object { $_.Trim() }
  $memoryMB = 0
  $freeMemoryMB = 0
  if ($memoryValues.Count -ge 2 -and [double]::TryParse($memoryValues[0], [ref]$memoryMB) -and $memoryMB -gt 0) {
    $vramGB = [math]::Round(($memoryMB / 1024), 1)
    $vramSource = "nvidia-smi"
    if ([double]::TryParse($memoryValues[1], [ref]$freeMemoryMB) -and $freeMemoryMB -ge 0) {
      $freeVramGB = [math]::Round(($freeMemoryMB / 1024), 2)
      $freeVramSource = "nvidia-smi"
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
  systemRamGB = $systemRamGB
  availableRamGB = $availableRamGB
  computerName = [string]$computer.Model
  detectedAt = (Get-Date).ToUniversalTime().ToString("o")
}
$json = $result | ConvertTo-Json -Depth 5 -Compress
Write-Output "HARDWARE_JSON:$json"
