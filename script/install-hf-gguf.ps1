param(
  [Parameter(Mandatory = $true)]
  [string]$RepoId,
  [string]$Filename,
  [string]$Revision = "main",
  [switch]$ListOnly
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

if ($RepoId -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*/[A-Za-z0-9][A-Za-z0-9._-]*$') {
  throw "Repository must use the owner/repository format."
}
if ([string]::IsNullOrWhiteSpace($Revision) -or $Revision -match '[\\/]\.\.|[\r\n]') {
  throw "Invalid revision."
}

$root = Join-Path $env:LOCALAPPDATA "WickedCode\models"
$repoFolder = ($RepoId -replace '/', '--') -replace '[^A-Za-z0-9._-]', '_'
$destination = Join-Path $root $repoFolder
New-Item -ItemType Directory -Force -Path $destination | Out-Null

$headers = @{ "User-Agent" = "WickedCode-LocalModelManager/1.0" }
$token = $env:HF_TOKEN
if (-not [string]::IsNullOrWhiteSpace($token)) {
  $headers["Authorization"] = "Bearer $token"
}

Write-Output "Reading Hugging Face model files for $RepoId ..."
$apiUri = "https://huggingface.co/api/models/$RepoId?blobs=true"
$model = Invoke-RestMethod -Uri $apiUri -Headers $headers -Method Get
$files = @($model.siblings | Where-Object { $_.rfilename -like '*.gguf' -and $_.rfilename -notmatch '(^|[/_-])mmproj([_-]|\.|$)|projector' })

if ($ListOnly) {
$hfConfig = $null
try {
  $configUri = "https://huggingface.co/$RepoId/resolve/$([uri]::EscapeDataString($Revision))/config.json"
  $hfConfig = Invoke-RestMethod -Uri $configUri -Headers $headers -Method Get -TimeoutSec 20
} catch {
  # Some GGUF repositories omit config.json or require gated access; retain API metadata as fallback.
}
$architectureList = @($model.config.architectures | Where-Object { $_ })
if ($architectureList.Count -eq 0 -and $hfConfig -and $hfConfig.architectures) { $architectureList = @($hfConfig.architectures | Where-Object { $_ }) }
$modelType = [string]$model.config.model_type
if ([string]::IsNullOrWhiteSpace($modelType) -and $hfConfig) { $modelType = [string]$hfConfig.model_type }
$contextLength = 0
if ($hfConfig) {
  foreach ($key in @("max_position_embeddings", "max_sequence_length", "n_positions", "seq_length")) {
    $candidate = $hfConfig.$key
    $parsedContext = 0L
    if ($null -ne $candidate -and [long]::TryParse([string]$candidate, [ref]$parsedContext) -and $parsedContext -gt 0) { $contextLength = $parsedContext; break }
  }
}
  $variants = @($files | ForEach-Object {
    $name = [string]$_.rfilename
    $quant = if ($name -match '(?i)(IQ[0-9]+(?:_[A-Z0-9]+)*|Q[0-9]+_[KMS]_[A-Z0-9]+|Q[0-9]+_[0-9]+|Q[0-9]+)(?=$|[._/-])') { $Matches[1].ToUpperInvariant() } else { "Unknown" }
    $size = if ($_.lfs -and $_.lfs.size) { [long]$_.lfs.size } elseif ($_.size) { [long]$_.size } else { 0 }
    [pscustomobject]@{
      filename = $name
      quantization = $quant
      sizeBytes = $size
      recommended = ($quant -eq "Q4_K_M")
      quantizationKnown = ($quant -ne "Unknown")
    }
  } | Sort-Object @{ Expression = { if ($_.quantization -eq "Q4_K_M") { 0 } elseif ($_.quantization -match '^Q4') { 1 } elseif ($_.quantization -match '^Q5') { 2 } else { 3 } } }, @{ Expression = { $_.sizeBytes } })
  if ($variants.Count -eq 0) { throw "No downloadable GGUF model files were found in this repository." }
  $architecture = $architectureList -join ", "
  $metadata = [ordered]@{
    architecture = $architecture
    modelType = $modelType
    contextLength = $contextLength
    pipelineTag = [string]$model.pipeline_tag
    license = [string]$model.cardData.license
    gated = [bool]$model.gated
    configMetadataSource = if ($hfConfig) { "config.json" } else { "model-api" }
    variants = @($variants)
  }
  Write-Output ("VARIANTS_JSON:" + ($metadata | ConvertTo-Json -Depth 6 -Compress))
  exit 0
}

if ([string]::IsNullOrWhiteSpace($Filename)) {
  $preferred = @($files | Where-Object { $_.rfilename -match '(?i)Q4_K_M' } | Sort-Object { $_.rfilename.Length })
  if ($preferred.Count -gt 0) {
    $selected = $preferred[0]
  } else {
    $fallback = @($files | Where-Object { $_.rfilename -match '(?i)Q4' } | Sort-Object { $_.rfilename.Length })
    if ($fallback.Count -eq 0) {
      throw "No GGUF Q4 quantization found. Enter an exact GGUF filename from the repository."
    }
    $selected = $fallback[0]
  }
  $Filename = $selected.rfilename
} else {
  $selected = $files | Where-Object { $_.rfilename -ceq $Filename } | Select-Object -First 1
  if (-not $selected) { throw "The selected GGUF file was not found in this repository (or is a projector file)." }
}

if ($Filename -match '(^|/)\.\.|[\\:]|^[\\/]') { throw "Unsafe model filename." }
$target = Join-Path $destination $Filename
$targetDirectory = Split-Path -Parent $target
New-Item -ItemType Directory -Force -Path $targetDirectory | Out-Null
$encodedRevision = [uri]::EscapeDataString($Revision)
$encodedPath = (($Filename -split '/') | ForEach-Object { [uri]::EscapeDataString($_) }) -join '/'
$downloadUri = "https://huggingface.co/$RepoId/resolve/$encodedRevision/$encodedPath?download=true"

# Validate an existing target instead of trusting its filename alone.
if (Test-Path -LiteralPath $target) {
  $existing = Get-Item -LiteralPath $target
  $existingValid = $false
  if ($existing.Length -ge 24) {
    $existingStream = $null
    $existingReader = $null
    try {
      $existingStream = [System.IO.File]::OpenRead($target)
      $existingReader = [System.IO.BinaryReader]::new($existingStream)
      $existingMagic = [System.Text.Encoding]::ASCII.GetString($existingReader.ReadBytes(4))
      $existingVersion = $existingReader.ReadUInt32()
      $existingTensors = $existingReader.ReadUInt64()
      $existingMetadata = $existingReader.ReadUInt64()
      $existingValid = ($existingMagic -ceq "GGUF" -and $existingVersion -ge 2 -and $existingVersion -le 3 -and $existingTensors -gt 0 -and $existingTensors -le 1000000 -and $existingMetadata -gt 0 -and $existingMetadata -le 1000000)
    } catch {
      $existingValid = $false
    } finally {
      if ($existingReader) { $existingReader.Dispose() } elseif ($existingStream) { $existingStream.Dispose() }
    }
  }
  if (-not $existingValid) {
    throw "An existing file at the target path is not a valid supported GGUF header. Move or remove it manually before retrying: $target"
  }
  Write-Output "Already downloaded and GGUF header validated: $target"
  exit 0
}

$partial = "$target.partial"
$partialStatePath = "$partial.wicked-download.json"
$expectedState = [ordered]@{
  repo_id = $RepoId
  filename = $Filename
  revision = $Revision
  download_url = $downloadUri
}
if (Test-Path -LiteralPath $partial) {
  $resumeMatches = $false
  if (Test-Path -LiteralPath $partialStatePath) {
    try {
      $priorState = Get-Content -LiteralPath $partialStatePath -Raw | ConvertFrom-Json
      $resumeMatches = ([string]$priorState.repo_id -ceq $RepoId -and [string]$priorState.filename -ceq $Filename -and [string]$priorState.revision -ceq $Revision -and [string]$priorState.download_url -ceq $downloadUri)
    } catch {
      $resumeMatches = $false
    }
  }
  if (-not $resumeMatches) {
    Remove-Item -LiteralPath $partial -Force
    Remove-Item -LiteralPath $partialStatePath -Force -ErrorAction SilentlyContinue
    Write-Output "Discarded a partial download whose source revision could not be verified; starting fresh."
  }
}
$expectedState | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $partialStatePath -Encoding UTF8
Write-Output "Downloading $Filename"
Write-Output "Destination: $target"
Write-Output "A .partial file is retained if interrupted; rerun to resume."

$curl = Get-Command curl.exe -ErrorAction SilentlyContinue
if (-not $curl) { throw "curl.exe is required (included with supported Windows versions)." }
$curlArgs = @("--fail", "--location", "--show-error", "--progress-bar", "--retry", "8", "--retry-delay", "2", "--continue-at", "-", "--output", $partial, "--header", "User-Agent: WickedCode-LocalModelManager/1.0")
if (-not [string]::IsNullOrWhiteSpace($token)) { $curlArgs += @("--header", "Authorization: Bearer $token") }
$curlArgs += $downloadUri
& $curl.Source @curlArgs
if ($LASTEXITCODE -ne 0) { throw "Hugging Face download failed with curl exit code $LASTEXITCODE. The partial file was kept for resume." }

$hash = (Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash.ToLowerInvariant()
if ($selected.lfs -and $selected.lfs.oid -match '^sha256:([a-fA-F0-9]{64})$') {
  $expected = $Matches[1].ToLowerInvariant()
  if ($hash -ne $expected) {
    Remove-Item -LiteralPath $partial -Force
    throw "SHA256 verification failed; incomplete or altered download was removed."
  }
}

# Reject obvious non-GGUF responses and truncated containers before installing.
$partialInfo = Get-Item -LiteralPath $partial
if ($partialInfo.Length -lt 24) {
  Remove-Item -LiteralPath $partial -Force
  throw "Downloaded file is too small to contain a GGUF header; the invalid partial file was removed."
}
$validationStream = [System.IO.File]::OpenRead($partial)
$validationReader = $null
try {
  $validationReader = [System.IO.BinaryReader]::new($validationStream)
  $magic = [System.Text.Encoding]::ASCII.GetString($validationReader.ReadBytes(4))
  $version = $validationReader.ReadUInt32()
  $tensorCount = $validationReader.ReadUInt64()
  $metadataCount = $validationReader.ReadUInt64()
} finally {
  if ($validationReader) { $validationReader.Dispose() } else { $validationStream.Dispose() }
}
if ($magic -cne "GGUF" -or $version -lt 2 -or $version -gt 3 -or $tensorCount -eq 0 -or $tensorCount -gt 1000000 -or $metadataCount -eq 0 -or $metadataCount -gt 1000000) {
  Remove-Item -LiteralPath $partial -Force
  throw "Downloaded file has an invalid or unsupported GGUF header; the invalid partial file was removed."
}
Move-Item -LiteralPath $partial -Destination $target
Remove-Item -LiteralPath $partialStatePath -Force -ErrorAction SilentlyContinue
$metadata = [ordered]@{
  repo_id = $RepoId
  filename = $Filename
  revision = $Revision
  downloaded_at_utc = [DateTime]::UtcNow.ToString("o")
  size_bytes = (Get-Item -LiteralPath $target).Length
  sha256 = $hash
  license = $model.cardData.license
  model_url = "https://huggingface.co/$RepoId"
  file_url = $downloadUri
}
$metadataPath = "$target.wicked-model.json"
$metadata | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $metadataPath -Encoding UTF8
Write-Output "Verified and installed: $target"
Write-Output "SHA256: $hash"
Write-Output "License metadata: $($metadata.license)"
