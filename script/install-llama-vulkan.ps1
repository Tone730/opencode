# Installs an official llama.cpp Windows x64 runtime selected for the detected GPU.
# NVIDIA: CUDA 13.5 or 12.4 when the installed driver supports it, otherwise Vulkan.
# AMD Radeon: Vulkan. No administrator rights or Ollama installation are required.
[CmdletBinding()]
param(
  [string]$InstallRoot = (Join-Path $env:LOCALAPPDATA "WickedCode\runtime\llama.cpp\active")
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

if (-not $IsWindows -and $env:OS -ne "Windows_NT") {
  throw "The Wicked Code runtime installer only supports Windows."
}
if (-not [Environment]::Is64BitOperatingSystem) {
  throw "The standalone runtime requires 64-bit Windows."
}

function Get-ReleaseAsset($Assets, [string]$Pattern) {
  return $Assets | Where-Object { $_.name -match $Pattern } | Select-Object -First 1
}

function Save-VerifiedAsset($Asset, [string]$Destination, $Headers) {
  Write-Output "Downloading $($Asset.name)"
  Invoke-WebRequest -Uri $Asset.browser_download_url -OutFile $Destination -Headers $Headers
  $actual = (Get-FileHash -Path $Destination -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($Asset.digest -and $Asset.digest.StartsWith("sha256:")) {
    $expected = $Asset.digest.Substring(7).ToLowerInvariant()
    if ($actual -ne $expected) {
      throw "SHA-256 verification failed for $($Asset.name)."
    }
    Write-Output "SHA-256 verified: $($Asset.name)"
  } else {
    Write-Warning "GitHub did not publish an asset digest for $($Asset.name); checksum recorded locally."
  }
  return $actual
}

$headers = @{ "User-Agent" = "WickedCode-StandaloneRuntime-Installer" }
$adapters = @(Get-CimInstance Win32_VideoController -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Name)
$gpuVendor = if ($adapters | Where-Object { $_ -match "NVIDIA|GeForce|Quadro|RTX" }) {
  "nvidia"
} elseif ($adapters | Where-Object { $_ -match "AMD|Radeon" }) {
  "amd"
} elseif ($adapters.Count -gt 0) {
  "other"
} else {
  "unknown"
}

$backend = "vulkan"
$cudaVersion = $null
if ($gpuVendor -eq "nvidia") {
  $nvidiaSmi = Get-Command "nvidia-smi.exe" -ErrorAction SilentlyContinue
  if ($nvidiaSmi) {
    $driverText = (& $nvidiaSmi.Source --query-gpu=driver_version --format=csv,noheader 2>$null | Select-Object -First 1).Trim()
    try {
      $driver = [version]$driverText
      if ($driver -ge [version]"580.65.06") {
        $cudaVersion = "13.5"
      } elseif ($driver -ge [version]"551.61") {
        $cudaVersion = "12.4"
      }
    } catch {
      Write-Warning "Could not parse NVIDIA driver version '$driverText'; using Vulkan fallback."
    }
  } else {
    Write-Output "NVIDIA driver utility not found; using cross-vendor Vulkan."
  }
}

Write-Output "Detected display adapters: $($adapters -join '; ')"
Write-Output "Detected GPU vendor: $gpuVendor"
if ($cudaVersion) { Write-Output "NVIDIA driver supports CUDA runtime $cudaVersion." }

$release = Invoke-RestMethod -Uri "https://api.github.com/repos/ggml-org/llama.cpp/releases/latest" -Headers $headers
$asset = $null
$runtimeAssets = @()
if ($cudaVersion) {
  $cudaPattern = "^llama-.*-bin-win-cuda-$([regex]::Escape($cudaVersion))-x64\.zip$"
  $cudartPattern = "^cudart-llama-bin-win-cuda-$([regex]::Escape($cudaVersion))-x64\.zip$"
  $cudaAsset = Get-ReleaseAsset $release.assets $cudaPattern
  $cudartAsset = Get-ReleaseAsset $release.assets $cudartPattern
  if ($cudaAsset -and $cudartAsset) {
    $backend = "cuda-$cudaVersion"
    $asset = $cudaAsset
    $runtimeAssets = @($cudaAsset, $cudartAsset)
  } else {
    Write-Warning "Matching CUDA runtime and DLL archives were not both published; falling back to Vulkan."
  }
}
if (-not $asset) {
  $asset = Get-ReleaseAsset $release.assets "^llama-.*-bin-win-vulkan-x64\.zip$"
  if (-not $asset) {
    throw "The latest official llama.cpp release does not publish a Windows x64 Vulkan archive."
  }
  $runtimeAssets = @($asset)
  $backend = "vulkan"
}

$tempRoot = Join-Path ([IO.Path]::GetTempPath()) ("wicked-code-llama-" + [Guid]::NewGuid().ToString("N"))
$expanded = Join-Path $tempRoot "expanded"
$staging = "$InstallRoot.staging"
$parent = Split-Path -Parent $InstallRoot
New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null
$hashes = @{}
try {
  Write-Output "Release: $($release.tag_name)"
  Write-Output "Selected backend: $backend"
  foreach ($runtimeAsset in $runtimeAssets) {
    $archive = Join-Path $tempRoot $runtimeAsset.name
    $hashes[$runtimeAsset.name] = Save-VerifiedAsset $runtimeAsset $archive $headers
    Expand-Archive -Path $archive -DestinationPath $expanded -Force
  }

  $server = Get-ChildItem -Path $expanded -Filter "llama-server.exe" -File -Recurse | Select-Object -First 1
  if (-not $server) {
    throw "The downloaded archive did not contain llama-server.exe."
  }

  if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
  New-Item -ItemType Directory -Path $staging -Force | Out-Null
  Get-ChildItem -Path $expanded -File -Recurse | ForEach-Object { Copy-Item -Path $_.FullName -Destination (Join-Path $staging $_.Name) -Force }
  $stagingExe = Join-Path $staging "llama-server.exe"
  if (-not (Test-Path $stagingExe)) {
    throw "Runtime staging failed: llama-server.exe is missing."
  }

  # Probe the staged executable before replacing a working installation.
  # --list-devices does not load a model and surfaces missing CUDA/Vulkan DLLs.
  $deviceProbe = @()
  $deviceProbeExitCode = $null
  try {
    $deviceProbe = @(& $stagingExe --list-devices 2>&1 | Select-Object -First 40 | ForEach-Object { [string]$_ })
    $deviceProbeExitCode = $LASTEXITCODE
    if ($deviceProbeExitCode -ne 0) {
      Write-Warning "Runtime device probe exited with code $deviceProbeExitCode. The CPU backend may still work; inspect device diagnostics after installation."
    }
  } catch {
    Write-Warning "Runtime device probe could not complete: $($_.Exception.Message)"
  }

  New-Item -ItemType Directory -Path $parent -Force | Out-Null
  $backup = "$InstallRoot.previous"
  if (Test-Path $backup) { Remove-Item $backup -Recurse -Force }
  if (Test-Path $InstallRoot) { Move-Item -Path $InstallRoot -Destination $backup }
  try {
    Move-Item -Path $staging -Destination $InstallRoot
  } catch {
    if (Test-Path $backup) { Move-Item -Path $backup -Destination $InstallRoot }
    throw
  }
  if (Test-Path $backup) { Remove-Item $backup -Recurse -Force }

  $metadata = [ordered]@{
    engine = "llama.cpp"
    backend = $backend
    gpuVendor = $gpuVendor
    detectedAdapters = $adapters
    nvidiaDriver = if ($driverText) { $driverText } else { $null }
    platform = "windows-x64"
    release = $release.tag_name
    assets = @($runtimeAssets | ForEach-Object { $_.name })
    sha256 = $hashes
    installedAt = (Get-Date).ToUniversalTime().ToString("o")
    executable = (Join-Path $InstallRoot "llama-server.exe")
    deviceProbeExitCode = $deviceProbeExitCode
    deviceProbe = @($deviceProbe)
  }
  $metadata | ConvertTo-Json -Depth 5 | Set-Content -Path (Join-Path $InstallRoot "wicked-runtime.json") -Encoding UTF8
  Write-Output "Wicked Code runtime installed successfully ($backend)."
  Write-Output "Executable: $(Join-Path $InstallRoot 'llama-server.exe')"
} finally {
  if (Test-Path $tempRoot) { Remove-Item $tempRoot -Recurse -Force -ErrorAction SilentlyContinue }
}
