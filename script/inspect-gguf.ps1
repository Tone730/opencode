param(
  [Parameter(Mandatory = $true)]
  [ValidateScript({ Test-Path -LiteralPath $_ -PathType Leaf })]
  [string]$ModelPath
)

$ErrorActionPreference = "Stop"
$MaxStringBytes = 1MB
$MaxMetadataEntries = 1000000
$MaxArrayItems = 1000000

function Read-GgufString {
  param([System.IO.BinaryReader]$Reader)
  $length = $Reader.ReadUInt64()
  if ($length -gt $MaxStringBytes -or $length -gt ($Reader.BaseStream.Length - $Reader.BaseStream.Position)) {
    throw "GGUF metadata contains an invalid or oversized string length."
  }
  $bytes = $Reader.ReadBytes([int]$length)
  if ($bytes.Length -ne [int]$length) { throw "GGUF metadata string is truncated." }
  return [System.Text.Encoding]::UTF8.GetString($bytes)
}

function Read-GgufScalar {
  param([System.IO.BinaryReader]$Reader, [uint32]$Type)
  switch ($Type) {
    0 { return [uint64]$Reader.ReadByte() }
    1 { return [int64]$Reader.ReadSByte() }
    2 { return [uint64]$Reader.ReadUInt16() }
    3 { return [int64]$Reader.ReadInt16() }
    4 { return [uint64]$Reader.ReadUInt32() }
    5 { return [int64]$Reader.ReadInt32() }
    6 { return [double]$Reader.ReadSingle() }
    7 { return [bool]$Reader.ReadByte() }
    8 { return (Read-GgufString -Reader $Reader) }
    10 { return [uint64]$Reader.ReadUInt64() }
    11 { return [int64]$Reader.ReadInt64() }
    12 { return [double]$Reader.ReadDouble() }
    default { throw "Unsupported GGUF scalar metadata type $Type." }
  }
}

function Skip-GgufValue {
  param([System.IO.BinaryReader]$Reader, [uint32]$Type)
  $widths = @{ 0 = 1; 1 = 1; 2 = 2; 3 = 2; 4 = 4; 5 = 4; 6 = 4; 7 = 1; 10 = 8; 11 = 8; 12 = 8 }
  if ($widths.ContainsKey([int]$Type)) {
    $bytes = [long]$widths[[int]$Type]
    if ($bytes -gt ($Reader.BaseStream.Length - $Reader.BaseStream.Position)) { throw "GGUF metadata value is truncated." }
    [void]$Reader.BaseStream.Seek($bytes, [System.IO.SeekOrigin]::Current)
    return
  }
  if ($Type -eq 8) { [void](Read-GgufString -Reader $Reader); return }
  if ($Type -ne 9) { throw "Unsupported GGUF metadata value type $Type." }

  $elementType = $Reader.ReadUInt32()
  $count = $Reader.ReadUInt64()
  if ($count -gt $MaxArrayItems) { throw "GGUF metadata array exceeds the safety limit." }
  if ($elementType -eq 8) {
    for ($i = [uint64]0; $i -lt $count; $i++) { [void](Read-GgufString -Reader $Reader) }
    return
  }
  if ($elementType -eq 9) { throw "Nested GGUF metadata arrays are not supported by this inspector." }
  if (-not $widths.ContainsKey([int]$elementType)) { throw "Unsupported GGUF array element type $elementType." }
  $totalBytes = [decimal]$count * [decimal]$widths[[int]$elementType]
  $remaining = [decimal]($Reader.BaseStream.Length - $Reader.BaseStream.Position)
  if ($totalBytes -gt $remaining) { throw "GGUF metadata array extends beyond the end of the file." }
  [void]$Reader.BaseStream.Seek([long]$totalBytes, [System.IO.SeekOrigin]::Current)
}

$fullPath = [IO.Path]::GetFullPath([Environment]::ExpandEnvironmentVariables($ModelPath))
$stream = [IO.File]::Open($fullPath, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::Read)
$reader = $null
try {
  if ($stream.Length -lt 24) { throw "File is too small to contain a GGUF header." }
  $reader = [System.IO.BinaryReader]::new($stream)
  $magic = [Text.Encoding]::ASCII.GetString($reader.ReadBytes(4))
  if ($magic -cne "GGUF") { throw "Invalid GGUF signature." }
  $version = $reader.ReadUInt32()
  if ($version -lt 2 -or $version -gt 3) { throw "Unsupported GGUF version $version." }
  $tensorCount = $reader.ReadUInt64()
  $metadataCount = $reader.ReadUInt64()
  if ($tensorCount -eq 0 -or $tensorCount -gt $MaxMetadataEntries -or $metadataCount -gt $MaxMetadataEntries) {
    throw "GGUF header contains implausible tensor or metadata counts."
  }

  $metadata = @{}
  for ($entry = [uint64]0; $entry -lt $metadataCount; $entry++) {
    if ($reader.BaseStream.Position -ge $reader.BaseStream.Length) { throw "GGUF metadata ended before the declared entry count." }
    $key = Read-GgufString -Reader $reader
    $type = $reader.ReadUInt32()
    if ($key -in @("general.architecture", "general.name", "general.basename", "general.file_type", "tokenizer.ggml.model")) {
      $metadata[$key] = Read-GgufScalar -Reader $reader -Type $type
    } elseif ($type -in @(0, 1, 2, 3, 4, 5, 10, 11)) {
      # Keep numeric architecture metadata without retaining unrelated values.
      $value = Read-GgufScalar -Reader $reader -Type $type
      if ($key -match '\.(context_length|block_count|embedding_length|attention\.head_count|attention\.head_count_kv)$') {
        $metadata[$key] = $value
      }
    } else {
      Skip-GgufValue -Reader $reader -Type $type
    }
  }

  $architecture = [string]$metadata["general.architecture"]
  $contextLength = $null
  $blockCount = $null
  $embeddingLength = $null
  $headCount = $null
  $kvHeadCount = $null
  if ($architecture) {
    $contextKey = "$architecture.context_length"
    $blockKey = "$architecture.block_count"
    $embeddingKey = "$architecture.embedding_length"
    $headKey = "$architecture.attention.head_count"
    $kvHeadKey = "$architecture.attention.head_count_kv"
    if ($metadata.ContainsKey($contextKey)) { $contextLength = $metadata[$contextKey] }
    if ($metadata.ContainsKey($blockKey)) { $blockCount = $metadata[$blockKey] }
    if ($metadata.ContainsKey($embeddingKey)) { $embeddingLength = $metadata[$embeddingKey] }
    if ($metadata.ContainsKey($headKey)) { $headCount = $metadata[$headKey] }
    if ($metadata.ContainsKey($kvHeadKey)) { $kvHeadCount = $metadata[$kvHeadKey] }
  }

  $result = [ordered]@{
    valid = $true
    path = $fullPath
    version = $version
    fileBytes = $stream.Length
    tensorCount = $tensorCount
    metadataCount = $metadataCount
    architecture = $architecture
    name = [string]$metadata["general.name"]
    basename = [string]$metadata["general.basename"]
    fileType = $metadata["general.file_type"]
    tokenizerModel = [string]$metadata["tokenizer.ggml.model"]
    contextLength = $contextLength
    blockCount = $blockCount
    embeddingLength = $embeddingLength
    attentionHeadCount = $headCount
    attentionKvHeadCount = $kvHeadCount
    inspection = "metadata-only"
  }
  Write-Output ("GGUF_INSPECTION_JSON:" + ($result | ConvertTo-Json -Depth 5 -Compress))
} finally {
  if ($reader) { $reader.Dispose() } else { $stream.Dispose() }
}
