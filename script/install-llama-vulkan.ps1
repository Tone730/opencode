# Installs the official cross-vendor llama.cpp Windows x64 Vulkan runtime for AMD and NVIDIA GPUs.
# No administrator rights or Ollama installation are required.
[CmdletBinding()]
param(
  [string]$InstallRoot = (Join-Path $env:LOCALAPPDATA "WickedCode\runtime\llama.cpp\vulkan")
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

if (-not $IsWindows -and $env:OS -ne "Windows_NT") {
  throw "The Wicked Code Vulkan runtime installer only supports Windows."
}
if (-not [Environment]::Is64BitOperatingSystem) {
  throw "The standalone Vulkan runtime requires 64-bit Windows."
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
Write-Output "Detected display adapters: $($adapters -join '; ')"
Write-Output "GPU vendor profile: $gpuVendor"
Write-Output "Selecting Vulkan: one runtime supports AMD and NVIDIA without requiring CUDA or ROCm."
$release = Invoke-RestMethod -Uri "https://api.github.com/repos/ggml-org/llama.cpp/releases/latest" -Headers $headers
$asset = $release.assets | Where-Object { $_.name -match "^llama-.*-bin-win-vulkan-x64\.zip$" } | Select-Object -First 1
if (-not $asset) {
  throw "The latest official llama.cpp release does not publish a Windows x64 Vulkan archive."
}

$tempRoot = Join-Path ([IO.Path]::GetTempPath()) ("wicked-code-llama-" + [Guid]::NewGuid().ToString("N"))
$archive = Join-Path $tempRoot $asset.name
$expanded = Join-Path $tempRoot "expanded"
$parent = Split-Path -Parent $InstallRoot
New-Item -ItemType Directory -Path $tempRoot -Force | Out-Null
try {
  Write-Output "Release: $($release.tag_name)"
  Write-Output "Downloading official Vulkan runtime: $($asset.name)"
  Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $archive -Headers $headers

  if ($asset.digest -and $asset.digest.StartsWith("sha256:")) {
    $expected = $asset.digest.Substring(7).ToLowerInvariant()
    $actual = (Get-FileHash -Path $archive -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($actual -ne $expected) {
      throw "SHA-256 verification failed for the downloaded llama.cpp archive."
    }
    Write-Output "SHA-256 verified."
  } else {
    Write-Warning "GitHub did not publish an asset digest for this release; archive integrity could not be independently checked."
  }

  Expand-Archive -Path $archive -DestinationPath $expanded -Force
  $server = Get-ChildItem -Path $expanded -Filter "llama-server.exe" -File -Recurse | Select-Object -First 1
  if (-not $server) {
    throw "The downloaded archive did not contain llama-server.exe."
  }

  $staging = "$InstallRoot.staging"
  if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
  New-Item -ItemType Directory -Path $staging -Force | Out-Null
  Copy-Item -Path (Join-Path $server.Directory.FullName "*") -Destination $staging -Recurse -Force
  if (-not (Test-Path (Join-Path $staging "llama-server.exe"))) {
    throw "Runtime staging failed: llama-server.exe is missing."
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
    backend = "vulkan"
    gpuVendor = $gpuVendor
    detectedAdapters = $adapters
    platform = "windows-x64"
    release = $release.tag_name
    asset = $asset.name
    sha256 = (Get-FileHash -Path $archive -Algorithm SHA256).Hash
    installedAt = (Get-Date).ToUniversalTime().ToString("o")
    executable = (Join-Path $InstallRoot "llama-server.exe")
  }
  $metadata | ConvertTo-Json -Depth 4 | Set-Content -Path (Join-Path $InstallRoot "wicked-runtime.json") -Encoding UTF8
  Write-Output "Wicked Code cross-vendor standalone runtime installed successfully."
  Write-Output "Executable: $(Join-Path $InstallRoot 'llama-server.exe')"
} finally {
  if (Test-Path $tempRoot) { Remove-Item $tempRoot -Recurse -Force -ErrorAction SilentlyContinue }
}
