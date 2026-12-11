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
$vramGB = $null
$vramSource = "unavailable"
$nvidiaSmi = Get-Command "nvidia-smi.exe" -ErrorAction SilentlyContinue
if ($vendor -eq "nvidia" -and $nvidiaSmi) {
  $memoryText = & $nvidiaSmi.Source --query-gpu=memory.total --format=csv,noheader,nounits 2>$null | Select-Object -First 1
  $memoryMB = 0
  if ([double]::TryParse(([string]$memoryText).Trim(), [ref]$memoryMB) -and $memoryMB -gt 0) {
    $vramGB = [math]::Round(($memoryMB / 1024), 1)
    $vramSource = "nvidia-smi"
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
  systemRamGB = $systemRamGB
  computerName = [string]$computer.Model
  detectedAt = (Get-Date).ToUniversalTime().ToString("o")
}
$json = $result | ConvertTo-Json -Depth 5 -Compress
Write-Output "HARDWARE_JSON:$json"
