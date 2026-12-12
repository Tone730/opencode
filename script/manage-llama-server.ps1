param(
  [Parameter(Mandatory = $true)]
  [ValidateSet("Start", "Stop", "Status", "Diagnostics", "Benchmark")]
  [string]$Action,
  [string]$ModelPath,
  [int]$Port = 12345,
  [int]$Context = 4096,
  [int]$GpuLayers = 99,
  [int]$Threads = 4,
  [int]$BatchSize = 256,
  [int]$UbatchSize = 128,
  [ValidateSet("Auto", "CUDA", "Vulkan", "CPU")]
  [string]$Backend = "Auto",
  [string]$TensorSplit = "",
  [int]$WarmupRuns = 1,
  [int]$SampleRuns = 3
)

$ErrorActionPreference = "Stop"
$runtimeRoot = Join-Path $env:LOCALAPPDATA "WickedCode\runtime\llama.cpp\active"
$modelRoot = Join-Path $env:LOCALAPPDATA "WickedCode\models"
$stateRoot = Join-Path $env:LOCALAPPDATA "WickedCode\server"
$stateFile = Join-Path $stateRoot "llama-server.json"
$logFile = Join-Path $stateRoot "llama-server.log"
$exe = Join-Path $runtimeRoot "llama-server.exe"
$runtimeManifest = Join-Path $runtimeRoot "wicked-runtime.json"

function Get-ServerState {
  if (-not (Test-Path -LiteralPath $stateFile)) { return $null }
  try { return (Get-Content -LiteralPath $stateFile -Raw | ConvertFrom-Json) } catch { return $null }
}

function Get-StartupFailureSummary {
  $stderrPath = $logFile + ".err"
  $stdoutLines = if (Test-Path -LiteralPath $logFile) { @(Get-Content -LiteralPath $logFile -Tail 30 -ErrorAction SilentlyContinue) } else { @() }
  $stderrLines = if (Test-Path -LiteralPath $stderrPath) { @(Get-Content -LiteralPath $stderrPath -Tail 30 -ErrorAction SilentlyContinue) } else { @() }
  $combined = (@($stderrLines) + @($stdoutLines)) -join [Environment]::NewLine
  $hints = [System.Collections.Generic.List[string]]::new()
  if ($combined -match "(?i)out of memory|not enough memory|failed to allocate|alloc.*failed") {
    $hints.Add("Reduce context to 2048, lower GPU layers, choose a smaller quantization, and close memory-heavy applications.")
  }
  if ($combined -match "(?i)no device|vulkan.*(error|failed)|cuda.*(error|failed)|ggml.*backend") {
    $hints.Add("GPU backend failed: update the GPU driver and reinstall the matching CUDA/Vulkan runtime; retry with fewer GPU layers.")
  }
  if ($combined -match "(?i)unsupported.*(tensor|architecture)|unknown model|failed to load model|invalid.*gguf") {
    $hints.Add("Model incompatibility: verify the GGUF file and try a build supported by the installed llama.cpp runtime.")
  }
  if ($combined -match "(?i)address already in use|bind.*failed|only one usage") {
    $hints.Add("Port conflict: choose another local port or stop the process currently using this port.")
  }
  if ($hints.Count -eq 0) {
    $hints.Add("No known failure signature matched. Review the captured log tail; try a smaller context and fewer GPU layers as a diagnostic.")
  }
  $tail = (@($stderrLines | Select-Object -Last 12) + @($stdoutLines | Select-Object -Last 8)) -join [Environment]::NewLine
  if ($tail.Length -gt 5000) { $tail = $tail.Substring($tail.Length - 5000) }
  return ("Recovery suggestions:" + [Environment]::NewLine + "- " + ($hints -join ([Environment]::NewLine + "- ")) + [Environment]::NewLine + "Recent server output:" + [Environment]::NewLine + $tail)
}
function Get-RuntimeDevices {
  if (-not (Test-Path -LiteralPath $exe -PathType Leaf)) {
    return [ordered]@{ supported = $false; exitCode = $null; output = @(); summary = "Runtime executable is missing." }
  }
  try {
    # llama.cpp exposes --list-devices without loading a model. Keep the
    # output bounded because diagnostics are also shown in the settings UI.
    $lines = @(& $exe --list-devices 2>&1 | Select-Object -First 40)
    $code = $LASTEXITCODE
    $rendered = @($lines | ForEach-Object { [string]$_ })
    $summary = if ($rendered.Count) { ($rendered -join " ").Trim() } else { "No device information returned." }
    if ($summary.Length -gt 4000) { $summary = $summary.Substring(0, 4000) }
    # Only advertise a GPU backend when llama.cpp reports a matching device.
    $hasCudaDevice = $summary -match "(?i)\bCUDA[0-9]*\s*:"
    $hasVulkanDevice = $summary -match "(?i)\bVulkan[0-9]*\s*:"
    $enumeratedDevices = @()
    foreach ($line in $rendered) {
      if ([string]$line -match "^\s*(CUDA|Vulkan)([0-9]+)\s*:\s*(.+?)\s*$") {
        $enumeratedDevices += [ordered]@{
          backend = $Matches[1]
          index = [int]$Matches[2]
          name = $Matches[3].Trim()
        }
      }
    }
    return [ordered]@{
      supported = ($code -eq 0)
      exitCode = $code
      output = $rendered
      summary = $summary
      hasCudaDevice = $hasCudaDevice
      hasVulkanDevice = $hasVulkanDevice
      hasGpuDevice = ($hasCudaDevice -or $hasVulkanDevice)
      devices = $enumeratedDevices
      deviceCount = $enumeratedDevices.Count
    }
  } catch {
    return [ordered]@{ supported = $false; exitCode = $null; output = @(); summary = $_.Exception.Message }
  }
}

function Test-ServerHealth {
  param(
    [int]$CheckPort,
    [int]$ExpectedProcessId = 0
  )
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$CheckPort/health" -TimeoutSec 2
    if ($response.StatusCode -lt 200 -or $response.StatusCode -ge 300) { return $false }
    # A successful HTTP response alone is not enough: another application may
    # already own the requested port. Confirm the listener belongs to our PID.
    if ($ExpectedProcessId -gt 0) {
      $listeners = @(Get-NetTCPConnection -LocalPort $CheckPort -State Listen -ErrorAction Stop)
      if (-not ($listeners | Where-Object { [int]$_.OwningProcess -eq $ExpectedProcessId })) { return $false }
    }
    return $true
  } catch { return $false }
}

if ($Port -lt 1024 -or $Port -gt 65535) { throw "Port must be between 1024 and 65535." }
if ($Context -lt 512 -or $Context -gt 131072) { throw "Context must be between 512 and 131072 tokens." }
if ($GpuLayers -lt 0 -or $GpuLayers -gt 999) { throw "GPU layers must be between 0 and 999." }
if ($Threads -lt 1 -or $Threads -gt 256) { throw "CPU threads must be between 1 and 256." }
if ($BatchSize -lt 1 -or $BatchSize -gt 2048) { throw "Batch size must be between 1 and 2048." }
if ($UbatchSize -lt 1 -or $UbatchSize -gt $BatchSize) { throw "Micro-batch size must be between 1 and the batch size." }

New-Item -ItemType Directory -Path $stateRoot -Force | Out-Null
$state = Get-ServerState

function Get-LocalServerTelemetry {
  param([object]$ServerState, [object]$ProcessInfo, [bool]$IsHealthy)
  $telemetry = [ordered]@{
    processWorkingSetMB = $null
    processPrivateMemoryMB = $null
    processCpuSeconds = $null
    uptimeSeconds = $null
    promptTokensPerSecond = $null
    generationTokensPerSecond = $null
    metricsAvailable = $false
    metricSamples = @()
  }
  if ($ProcessInfo -and $ProcessInfo.ProcessId) {
    try {
      $processSnapshot = Get-Process -Id ([int]$ProcessInfo.ProcessId) -ErrorAction Stop
      $telemetry.processWorkingSetMB = [Math]::Round($processSnapshot.WorkingSet64 / 1MB, 1)
      $telemetry.processPrivateMemoryMB = [Math]::Round($processSnapshot.PrivateMemorySize64 / 1MB, 1)
      $telemetry.processCpuSeconds = [Math]::Round($processSnapshot.CPU, 1)
      if ($ServerState.startedAtUtc) {
        $started = [DateTime]::Parse([string]$ServerState.startedAtUtc).ToUniversalTime()
        $telemetry.uptimeSeconds = [Math]::Max(0, [int]([DateTime]::UtcNow - $started).TotalSeconds)
      }
    } catch { }
  }
  $logPath = $logFile
  $logErrorPath = $logFile + ".err"
  $recentLog = @()
  if (Test-Path -LiteralPath $logPath) { $recentLog += @(Get-Content -LiteralPath $logPath -Tail 80 -ErrorAction SilentlyContinue) }
  if (Test-Path -LiteralPath $logErrorPath) { $recentLog += @(Get-Content -LiteralPath $logErrorPath -Tail 80 -ErrorAction SilentlyContinue) }
  foreach ($line in $recentLog) {
    if ([string]$line -match "(?i)eval time\s*=\s*[\d.]+\s*ms\s*/\s*[\d,]+\s*tokens\s*\(([\d.]+)\s*tokens per second\)") {
      $telemetry.generationTokensPerSecond = [double]$Matches[1]
    }
    if ([string]$line -match "(?i)prompt eval time\s*=\s*[\d.]+\s*ms\s*/\s*[\d,]+\s*tokens\s*\(([\d.]+)\s*tokens per second\)") {
      $telemetry.promptTokensPerSecond = [double]$Matches[1]
    }
  }
  if ($IsHealthy -and $ServerState.port) {
    try {
      # The server manager only targets the loopback API; no remote host is queried.
      $metricsResponse = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$([int]$ServerState.port)/metrics" -TimeoutSec 2
      if ($metricsResponse.StatusCode -eq 200) {
        $metricLines = @(([string]$metricsResponse.Content -split "`r?`n") | Where-Object { $_ -match "^(llamacpp:)?(prompt_tokens_seconds|tokens_predicted_seconds|tokens_predicted_total|prompt_tokens_total|kv_cache_usage_ratio|requests_processing)(\{|\s|$)" } | Select-Object -First 12)
        $telemetry.metricSamples = $metricLines
        $telemetry.metricsAvailable = ($metricLines.Count -gt 0)
        foreach ($line in $metricLines) {
          if ($line -match "^(?:llamacpp:)?prompt_tokens_seconds(?:\{[^}]*\})?\s+([0-9.eE+-]+)$") { $telemetry.promptTokensPerSecond = [double]$Matches[1] }
          if ($line -match "^(?:llamacpp:)?tokens_predicted_seconds(?:\{[^}]*\})?\s+([0-9.eE+-]+)$") { $telemetry.generationTokensPerSecond = [double]$Matches[1] }
        }
      }
    } catch { }
  }
  return $telemetry
}

function Get-LocalGpuMemorySnapshot {
  # Windows WDDM counters are vendor-neutral and expose dedicated memory
  # usage per adapter instance for AMD and NVIDIA when the driver publishes them.
  try {
    $counter = Get-Counter -Counter '\GPU Adapter Memory(*)\Dedicated Usage' -ErrorAction Stop
    return @($counter.CounterSamples | Where-Object { $_.InstanceName } | ForEach-Object {
      [ordered]@{
        instance = [string]$_.InstanceName
        dedicatedMB = [Math]::Round(([double]$_.CookedValue / 1MB), 1)
        source = "Windows GPU Adapter Memory performance counter"
      }
    })
  } catch {
    return @()
  }
}

function Update-LocalGpuMemoryPeaks {
  param([hashtable]$Peaks, [hashtable]$Baseline)
  foreach ($sample in @(Get-LocalGpuMemorySnapshot)) {
    $key = [string]$sample.instance
    $baselineMB = if ($Baseline.ContainsKey($key)) { [double]$Baseline[$key].dedicatedMB } else { $null }
    $previousPeak = if ($Peaks.ContainsKey($key)) { [double]$Peaks[$key].dedicatedMB } else { [double]$sample.dedicatedMB }
    $peakMB = [Math]::Max($previousPeak, [double]$sample.dedicatedMB)
    $Peaks[$key] = [ordered]@{
      instance = $key
      dedicatedMB = [Math]::Round($peakMB, 1)
      baselineMB = if ($null -ne $baselineMB) { [Math]::Round($baselineMB, 1) } else { $null }
      increaseMB = if ($null -ne $baselineMB) { [Math]::Round([Math]::Max(0, $peakMB - $baselineMB), 1) } else { $null }
      source = [string]$sample.source
    }
  }
}

if ($Action -eq "Benchmark") {
  if ($WarmupRuns -lt 0 -or $WarmupRuns -gt 3) { throw "Warm-up runs must be between 0 and 3." }
  if ($SampleRuns -lt 2 -or $SampleRuns -gt 10) { throw "Benchmark sample runs must be between 2 and 10." }
  if (-not $state -or -not $state.pid -or -not $state.port) { throw "Start the Wicked Code local inference server before benchmarking." }
  $benchmarkProcess = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$state.pid)" -ErrorAction SilentlyContinue
  $ownsRuntime = $benchmarkProcess -and $benchmarkProcess.ExecutablePath -and ([IO.Path]::GetFullPath($benchmarkProcess.ExecutablePath) -ieq [IO.Path]::GetFullPath($exe))
  if (-not $ownsRuntime -or -not (Test-ServerHealth -CheckPort ([int]$state.port) -ExpectedProcessId ([int]$state.pid))) {
    throw "The recorded local server is not healthy or does not belong to Wicked Code. Run Diagnostics and restart it before benchmarking."
  }
  $benchmarkPort = [int]$state.port
  $runtimeFileVersion = $null
  $runtimeProductVersion = $null
  $runtimeSha256 = $null
  $runtimeManifestBackend = $null
  $hardwareFingerprint = $null
  try {
    $versionInfo = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    $runtimeFileVersion = $versionInfo.FileVersion
    $runtimeProductVersion = $versionInfo.ProductVersion
  } catch { }
  try { $runtimeSha256 = (Get-FileHash -LiteralPath $exe -Algorithm SHA256 -ErrorAction Stop).Hash.ToLowerInvariant() } catch { }
  try {
    if (Test-Path -LiteralPath $runtimeManifest -PathType Leaf) {
      $manifest = Get-Content -LiteralPath $runtimeManifest -Raw | ConvertFrom-Json
      if ($manifest.backend) { $runtimeManifestBackend = [string]$manifest.backend }
    }
  } catch { }
  try {
    $adapterIdentity = @(Get-CimInstance Win32_VideoController -ErrorAction Stop | ForEach-Object {
      "$(([string]$_.Name).Trim())|driver=$(([string]$_.DriverVersion).Trim())"
    } | Sort-Object)
    $wmiIdentity = $adapterIdentity -join "; "
    $runtimeDeviceIdentity = @($state.devices) -join " | "
    $cpuIdentity = [string](Get-CimInstance Win32_Processor -ErrorAction Stop | Select-Object -First 1 -ExpandProperty Name)
    $systemMemoryGB = [Math]::Round(([double](Get-CimInstance Win32_ComputerSystem -ErrorAction Stop).TotalPhysicalMemory / 1GB), 1)
    $osVersion = [string](Get-CimInstance Win32_OperatingSystem -ErrorAction Stop).Version
    $hardwareFingerprint = "cpu=$($cpuIdentity.Trim()); ramGB=$systemMemoryGB; os=$osVersion; gpu=$wmiIdentity; llama.cpp=$runtimeDeviceIdentity"
  } catch { }
  $benchmarkUri = "http://127.0.0.1:$benchmarkPort/v1/completions"
  $promptSuite = @(
    [ordered]@{ id = "code"; prompt = "Write a concise Python function that validates a list of integers, removes duplicates while preserving order, and includes a short docstring. Return code only." },
    [ordered]@{ id = "reasoning"; prompt = "A job takes 8 minutes on one worker. Four independent identical jobs run concurrently on four workers with no overhead. Explain the total elapsed time in one sentence." },
    [ordered]@{ id = "structured"; prompt = "Return a JSON object with keys name, language, and features. Use name Wicked Code, language TypeScript, and features as an array containing local inference and profiling. Return valid JSON only." }
  )
  # Poll the local server process while each request is in flight so short-lived
  # working-set spikes are not hidden by before/after-only snapshots.
  Add-Type -AssemblyName System.Net.Http
  $gpuMemoryBaseline = @{}
  foreach ($sample in @(Get-LocalGpuMemorySnapshot)) {
    $gpuMemoryBaseline[[string]$sample.instance] = $sample
  }
  $gpuMemoryPeaks = @{}
  function Invoke-LocalBenchmarkRequest {
    param([string]$Uri, [string]$Body, [int]$ProcessId, [hashtable]$GpuMemoryPeaks, [hashtable]$GpuMemoryBaseline)
    $client = [System.Net.Http.HttpClient]::new()
    $client.Timeout = [System.Threading.Timeout]::InfiniteTimeSpan
    $content = [System.Net.Http.StringContent]::new($Body, [Text.Encoding]::UTF8, "application/json")
    $cancellation = [System.Threading.CancellationTokenSource]::new()
    $cancellation.CancelAfter([TimeSpan]::FromSeconds(180))
    $response = $null
    $peakMB = $null
    $lastGpuSampleAt = [DateTime]::MinValue
    try {
      $task = $client.PostAsync([Uri]$Uri, $content, $cancellation.Token)
      while (-not $task.IsCompleted) {
        try {
          $processSnapshot = Get-Process -Id $ProcessId -ErrorAction Stop
          $processSnapshot.Refresh()
          $workingSet = [Math]::Round($processSnapshot.WorkingSet64 / 1MB, 1)
          if ($null -eq $peakMB -or $workingSet -gt $peakMB) { $peakMB = $workingSet }
        } catch { }
        if (([DateTime]::UtcNow - $lastGpuSampleAt).TotalSeconds -ge 1) {
          Update-LocalGpuMemoryPeaks -Peaks $GpuMemoryPeaks -Baseline $GpuMemoryBaseline
          $lastGpuSampleAt = [DateTime]::UtcNow
        }
        Start-Sleep -Milliseconds 200
      }
      $response = $task.GetAwaiter().GetResult()
      if (-not $response.IsSuccessStatusCode) {
        throw "HTTP $([int]$response.StatusCode) $($response.ReasonPhrase)"
      }
      $responseText = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult()
      try { $parsed = $responseText | ConvertFrom-Json } catch { throw "The local server returned invalid JSON: $($_.Exception.Message)" }
      try {
        $processSnapshot = Get-Process -Id $ProcessId -ErrorAction Stop
        $processSnapshot.Refresh()
        $workingSet = [Math]::Round($processSnapshot.WorkingSet64 / 1MB, 1)
        if ($null -eq $peakMB -or $workingSet -gt $peakMB) { $peakMB = $workingSet }
      } catch { }
      Update-LocalGpuMemoryPeaks -Peaks $GpuMemoryPeaks -Baseline $GpuMemoryBaseline
      return [ordered]@{ response = $parsed; peakWorkingSetMB = $peakMB }
    } finally {
      if ($response) { $response.Dispose() }
      $content.Dispose()
      $cancellation.Dispose()
      $client.Dispose()
    }
  }
  $beforeMemoryMB = $null
  try { $beforeMemoryMB = [Math]::Round((Get-Process -Id ([int]$state.pid) -ErrorAction Stop).WorkingSet64 / 1MB, 1) } catch { }
  $peakMemoryMB = $beforeMemoryMB
  $samples = @()
  $warmupsCompleted = 0
  $promptSummaries = @()
  foreach ($promptCase in $promptSuite) {
    $promptSamples = @()
    $requestBody = @{ model = "wicked-local"; prompt = $promptCase.prompt; max_tokens = 96; temperature = 0; stream = $false } | ConvertTo-Json -Depth 4
    for ($run = 0; $run -lt ($WarmupRuns + $SampleRuns); $run++) {
      $timer = [System.Diagnostics.Stopwatch]::StartNew()
      try {
        $requestResult = Invoke-LocalBenchmarkRequest -Uri $benchmarkUri -Body $requestBody -ProcessId ([int]$state.pid) -GpuMemoryPeaks $gpuMemoryPeaks -GpuMemoryBaseline $gpuMemoryBaseline
        $response = $requestResult.response
        $samplePeakMemoryMB = $requestResult.peakWorkingSetMB
        if ($null -ne $samplePeakMemoryMB -and ($null -eq $peakMemoryMB -or $samplePeakMemoryMB -gt $peakMemoryMB)) { $peakMemoryMB = $samplePeakMemoryMB }
      } catch {
        throw "Local benchmark request failed for prompt '$($promptCase.id)', run $($run + 1). Confirm the server is healthy and supports the OpenAI-compatible /v1/completions endpoint. Details: $($_.Exception.Message)"
      } finally {
        $timer.Stop()
      }
      if ($run -lt $WarmupRuns) {
        $warmupsCompleted++
        continue
      }
      $completionTokens = $null
      if ($response.usage -and $null -ne $response.usage.completion_tokens) { $completionTokens = [double]$response.usage.completion_tokens }
      $generationTokens = $null
      $generationMs = $null
      if ($response.timings) {
        if ($null -ne $response.timings.predicted_n) { $generationTokens = [double]$response.timings.predicted_n }
        if ($null -ne $response.timings.predicted_ms) { $generationMs = [double]$response.timings.predicted_ms }
      }
      if (($null -eq $generationTokens -or $generationTokens -le 0) -and $null -ne $completionTokens) { $generationTokens = $completionTokens }
      $tokensPerSecond = $null
      $rateSource = "wall-clock"
      if ($null -ne $generationTokens -and $generationTokens -gt 0) {
        if ($null -ne $generationMs -and $generationMs -gt 0) {
          $tokensPerSecond = [Math]::Round(($generationTokens / $generationMs) * 1000, 2)
          $rateSource = "llama.cpp generation timing"
        } elseif ($timer.Elapsed.TotalSeconds -gt 0) {
          $tokensPerSecond = [Math]::Round($generationTokens / $timer.Elapsed.TotalSeconds, 2)
        }
      }
      $sample = [ordered]@{
        prompt = $promptCase.id
        run = $promptSamples.Count + 1
        latencyMs = [Math]::Round($timer.Elapsed.TotalMilliseconds, 1)
        completionTokens = if ($null -ne $completionTokens) { [int]$completionTokens } else { $null }
        generationTokensPerSecond = $tokensPerSecond
        peakWorkingSetMB = $samplePeakMemoryMB
        rateSource = $rateSource
      }
      $promptSamples += $sample
      $samples += $sample
    }
    $promptLatencies = @($promptSamples | ForEach-Object { [double]$_.latencyMs } | Sort-Object)
    $promptMedianLatency = if ($promptLatencies.Count % 2 -eq 1) { $promptLatencies[[int][Math]::Floor($promptLatencies.Count / 2)] } else { ($promptLatencies[$promptLatencies.Count / 2 - 1] + $promptLatencies[$promptLatencies.Count / 2]) / 2 }
    $promptRates = @($promptSamples | Where-Object { $null -ne $_.generationTokensPerSecond } | ForEach-Object { [double]$_.generationTokensPerSecond } | Sort-Object)
    $promptMedianRate = $null
    if ($promptRates.Count -gt 0) {
      $promptMedianRate = if ($promptRates.Count % 2 -eq 1) { $promptRates[[int][Math]::Floor($promptRates.Count / 2)] } else { [Math]::Round(($promptRates[$promptRates.Count / 2 - 1] + $promptRates[$promptRates.Count / 2]) / 2, 2) }
    }
    $promptSummaries += [ordered]@{
      prompt = $promptCase.id
      sampleRuns = $promptSamples.Count
      medianLatencyMs = [Math]::Round([double]$promptMedianLatency, 1)
      medianGenerationTokensPerSecond = $promptMedianRate
    }
  }
  $afterMemoryMB = $null
  try { $afterMemoryMB = [Math]::Round((Get-Process -Id ([int]$state.pid) -ErrorAction Stop).WorkingSet64 / 1MB, 1) } catch { }
  $latencies = @($samples | ForEach-Object { [double]$_.latencyMs } | Sort-Object)
  $medianLatencyMs = if ($latencies.Count % 2 -eq 1) { $latencies[[int][Math]::Floor($latencies.Count / 2)] } else { ($latencies[$latencies.Count / 2 - 1] + $latencies[$latencies.Count / 2]) / 2 }
  $rates = @($samples | Where-Object { $null -ne $_.generationTokensPerSecond } | ForEach-Object { [double]$_.generationTokensPerSecond } | Sort-Object)
  $medianTokensPerSecond = $null
  if ($rates.Count -gt 0) {
    $medianTokensPerSecond = if ($rates.Count % 2 -eq 1) { $rates[[int][Math]::Floor($rates.Count / 2)] } else { [Math]::Round(($rates[$rates.Count / 2 - 1] + $rates[$rates.Count / 2]) / 2, 2) }
  }
  $report = [ordered]@{
    model = [IO.Path]::GetFileName([string]$state.model)
    backend = $state.backend
    runtime = [ordered]@{
      backend = $runtimeManifestBackend
      fileVersion = $runtimeFileVersion
      productVersion = $runtimeProductVersion
      executableSha256 = $runtimeSha256
    }
    deviceSummary = (@($state.devices) -join " | ")
    hardwareFingerprint = $hardwareFingerprint
    gpuMemory = @($gpuMemoryPeaks.Values | Sort-Object instance)
    gpuMemorySource = if ($gpuMemoryPeaks.Count -gt 0) { "Windows WDDM per-adapter dedicated-memory counters; peak and increase are system-wide, not process-attributed; baseline is sampled before the suite" } else { "unavailable (driver counters may be unsupported or disabled)" }
    context = $state.context
    gpuLayers = $state.gpuLayers
    port = $benchmarkPort
    warmupRuns = $warmupsCompleted
    sampleRuns = $samples.Count
    medianLatencyMs = [Math]::Round([double]$medianLatencyMs, 1)
    medianGenerationTokensPerSecond = $medianTokensPerSecond
    memoryBeforeMB = $beforeMemoryMB
    memoryAfterMB = $afterMemoryMB
    memoryDeltaMB = if ($null -ne $beforeMemoryMB -and $null -ne $afterMemoryMB) { [Math]::Round($afterMemoryMB - $beforeMemoryMB, 1) } else { $null }
    peakWorkingSetMB = $peakMemoryMB
    peakMemoryAboveBaselineMB = if ($null -ne $beforeMemoryMB -and $null -ne $peakMemoryMB) { [Math]::Round($peakMemoryMB - $beforeMemoryMB, 1) } else { $null }
    promptSummaries = $promptSummaries
    samples = $samples
    measuredAtUtc = [DateTime]::UtcNow.ToString("o")
    note = "Three-prompt local suite (code, reasoning, structured output); compare only the same model, suite, runtime fingerprint, and hardware. GPU dedicated-memory samples are system-wide per-adapter counters, not memory attributable solely to llama-server. Wall-clock rates include request overhead when llama.cpp timing is unavailable."
  }
  Write-Output ("BENCHMARK_JSON:" + ($report | ConvertTo-Json -Depth 6 -Compress))
  exit 0
}

if ($Action -eq "Diagnostics") {
  $process = $null
  $healthy = $false
  if ($state -and $state.pid) {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$state.pid)" -ErrorAction SilentlyContinue
    $ownsRuntime = $process -and $process.ExecutablePath -and ([IO.Path]::GetFullPath($process.ExecutablePath) -ieq [IO.Path]::GetFullPath($exe))
    if ($ownsRuntime) {
      $healthy = Test-ServerHealth -CheckPort ([int]$state.port) -ExpectedProcessId ([int]$state.pid)
    }
  }
  $stdout = if (Test-Path -LiteralPath $logFile) { @(Get-Content -LiteralPath $logFile -Tail 120 -ErrorAction SilentlyContinue) } else { @() }
  $stderrPath = $logFile + ".err"
  $stderr = if (Test-Path -LiteralPath $stderrPath) { @(Get-Content -LiteralPath $stderrPath -Tail 120 -ErrorAction SilentlyContinue) } else { @() }
  $combined = (@($stdout) + @($stderr)) -join "`n"
  $hints = [System.Collections.Generic.List[string]]::new()
  if ($combined -match "(?i)out of memory|not enough memory|failed to allocate|alloc.*failed") {
    $hints.Add("Memory allocation failed: choose a smaller GGUF quantization, lower context to 2048, reduce GPU layers, and close memory-heavy applications.")
  }
  if ($combined -match "(?i)no device|vulkan.*(error|failed)|cuda.*(error|failed)|ggml.*backend") {
    $hints.Add("GPU backend initialization failed: update the GPU driver, reinstall the matching CUDA/Vulkan runtime, or retry with fewer GPU layers.")
  }
  if ($combined -match "(?i)unsupported.*(tensor|architecture)|unknown model|failed to load model|invalid.*gguf") {
    $hints.Add("Model load failed: verify the GGUF download completed, choose a compatible GGUF build, and check that the model supports this llama.cpp version.")
  }
  if ($combined -match "(?i)address already in use|bind.*failed|only one usage") {
    $hints.Add("Port is already occupied: choose another local port or stop the application currently listening on this port.")
  }
  if ($hints.Count -eq 0 -and -not $healthy) {
    $hints.Add("No known failure signature found. Review the recent stdout and stderr below; retry with a smaller context if startup is slow or memory constrained.")
  }
  $devices = Get-RuntimeDevices
  $telemetry = Get-LocalServerTelemetry -ServerState $state -ProcessInfo $process -IsHealthy $healthy
  $report = [ordered]@{
    status = if ($healthy) { "running" } elseif ($state -and $state.pid -and $process) { "process-unhealthy" } else { "stopped-or-stale" }
    pid = if ($state) { $state.pid } else { $null }
    port = if ($state) { $state.port } else { $null }
    model = if ($state) { $state.model } else { $null }
    backend = if ($state -and $state.backend) { $state.backend } else { $null }
    devices = $devices
    telemetry = $telemetry
    stdout = @($stdout)
    stderr = @($stderr)
    hints = @($hints)
    checkedAtUtc = [DateTime]::UtcNow.ToString("o")
  }
  Write-Output ("DIAGNOSTICS_JSON:" + ($report | ConvertTo-Json -Depth 5 -Compress))
  exit 0
}

if ($Action -eq "Status") {
  if ($state -and $state.pid) {
    $process = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$state.pid)" -ErrorAction SilentlyContinue
    $ownsRuntime = $process -and $process.ExecutablePath -and ([IO.Path]::GetFullPath($process.ExecutablePath) -ieq [IO.Path]::GetFullPath($exe))
    if ($ownsRuntime -and (Test-ServerHealth -CheckPort ([int]$state.port) -ExpectedProcessId ([int]$state.pid))) {
      Write-Output "RUNNING|$($state.model)|$($state.port)|$($state.pid)|backend=$($state.backend)"
      exit 0
    }
  }
  Write-Output "STOPPED"
  exit 0
}

if ($Action -eq "Stop") {
  if (-not $state -or -not $state.pid) {
    Write-Output "STOPPED"
    exit 0
  }
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$state.pid)" -ErrorAction SilentlyContinue
  if ($process -and $process.ExecutablePath -and ([IO.Path]::GetFullPath($process.ExecutablePath) -ieq [IO.Path]::GetFullPath($exe))) {
    Stop-Process -Id ([int]$state.pid) -Force -ErrorAction SilentlyContinue
    for ($i = 0; $i -lt 10; $i++) {
      if (-not (Get-Process -Id ([int]$state.pid) -ErrorAction SilentlyContinue)) { break }
      Start-Sleep -Milliseconds 250
    }
    if (Get-Process -Id ([int]$state.pid) -ErrorAction SilentlyContinue) {
      throw "llama-server process $($state.pid) did not exit after the stop request."
    }
    Write-Output "STOPPED|$($state.pid)"
  } else {
    Write-Output "STALE_STATE"
  }
  Remove-Item -LiteralPath $stateFile -Force -ErrorAction SilentlyContinue
  exit 0
}

if (-not (Test-Path -LiteralPath $exe)) { throw "llama-server.exe is missing. Install the standalone runtime first." }

# Read the installer manifest so a requested backend cannot silently mismatch
# the actual binary package. CPU mode is always available as a safe fallback.
$installedBackend = "unknown"
if (Test-Path -LiteralPath $runtimeManifest -PathType Leaf) {
  try {
    $runtimeInfo = Get-Content -LiteralPath $runtimeManifest -Raw | ConvertFrom-Json
    if ($runtimeInfo.backend) { $installedBackend = [string]$runtimeInfo.backend }
  } catch {
    Write-Warning "Runtime manifest is unreadable; backend compatibility cannot be confirmed."
  }
}
$effectiveBackend = if ($Backend -eq "Auto") { $installedBackend } else { $Backend.ToLowerInvariant() }
if ($Backend -eq "CUDA" -and $installedBackend -notmatch "^cuda-") {
  throw "CUDA was requested, but the installed runtime backend is '$installedBackend'. Reinstall using the NVIDIA CUDA runtime or choose Auto/Vulkan/CPU."
}
if ($Backend -eq "Vulkan" -and $installedBackend -ne "vulkan") {
  throw "Vulkan was requested, but the installed runtime backend is '$installedBackend'. Reinstall the Vulkan runtime or choose Auto/CPU."
}
if ($Backend -eq "CPU") { $GpuLayers = 0 }
if (-not [string]::IsNullOrWhiteSpace($TensorSplit)) {
  if ($Backend -eq "CPU") {
    throw "Tensor split cannot be used with the CPU-only backend. Choose CUDA, Vulkan, or Auto."
  }
  $splitParts = @($TensorSplit -split ',')
  $splitValues = @()
  foreach ($part in $splitParts) {
    $value = 0.0
    if (-not [double]::TryParse($part.Trim(), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$value) -or
        [double]::IsNaN($value) -or [double]::IsInfinity($value) -or $value -le 0) {
      throw "Tensor split must be comma-separated positive numeric ratios, for example 1,1 or 2,1."
    }
    $splitValues += $value
  }
  if ($splitValues.Count -lt 2 -or $splitValues.Count -gt 16) {
    throw "Tensor split requires 2 to 16 positive ratios; leave it blank for automatic single-device placement."
  }
}
$deviceReport = Get-RuntimeDevices
if ($deviceReport.supported) {
  Write-Output ("DEVICE_SCAN|supported=true|cuda=$($deviceReport.hasCudaDevice)|vulkan=$($deviceReport.hasVulkanDevice)|output=" + ($deviceReport.summary -replace "[\r\n|]", " "))
  if ($Backend -eq "CUDA" -and -not $deviceReport.hasCudaDevice) {
    throw "The CUDA runtime is installed, but llama.cpp did not enumerate a CUDA device. Update the NVIDIA driver or select Vulkan/CPU."
  }
  if ($Backend -eq "Vulkan" -and -not $deviceReport.hasVulkanDevice) {
    throw "The Vulkan runtime is installed, but llama.cpp did not enumerate a Vulkan device. Update the GPU driver or select CPU."
  }
  if ($Backend -eq "Auto" -and $GpuLayers -gt 0 -and -not $deviceReport.hasGpuDevice) {
    Write-Warning "No CUDA or Vulkan GPU device was enumerated. Switching to CPU-only inference instead of failing GPU allocation."
    $GpuLayers = 0
    $effectiveBackend = "cpu-fallback"
  }
  if (-not [string]::IsNullOrWhiteSpace($TensorSplit)) {
    if (-not $deviceReport.devices -or $deviceReport.devices.Count -lt 2) {
      throw "A tensor split was requested, but llama.cpp did not enumerate at least two GPU devices. Clear Tensor Split or verify the runtime backend."
    }
    if ($splitValues.Count -ne $deviceReport.devices.Count) {
      throw "Tensor split has $($splitValues.Count) ratios but llama.cpp enumerated $($deviceReport.devices.Count) devices. Supply one ratio per enumerated device in listed order."
    }
    Write-Output ("MULTI_GPU|devices=$($deviceReport.deviceCount)|tensorSplit=$TensorSplit|placement=explicit")
  }
} else {
  if (-not [string]::IsNullOrWhiteSpace($TensorSplit)) {
    throw "Cannot apply tensor split because llama.cpp device enumeration failed."
  }
  Write-Warning "llama.cpp device enumeration was unavailable or returned an error: $($deviceReport.summary). Automatic GPU selection remains unverified."
  if ($Backend -eq "Auto" -and $installedBackend -eq "unknown" -and $GpuLayers -gt 0) {
    Write-Warning "Runtime backend is unknown; set GPU layers to 0 if startup fails."
  }
}
Write-Output "RUNTIME_BACKEND|requested=$Backend|installed=$installedBackend|effective=$effectiveBackend|gpuLayers=$GpuLayers"
if ([string]::IsNullOrWhiteSpace($ModelPath)) { throw "Select a downloaded GGUF model first." }
$expandedModelPath = [Environment]::ExpandEnvironmentVariables($ModelPath)
$modelFull = [IO.Path]::GetFullPath($expandedModelPath)
$rootFull = [IO.Path]::GetFullPath($modelRoot).TrimEnd('\') + '\'
if (-not $modelFull.StartsWith($rootFull, [StringComparison]::OrdinalIgnoreCase)) {
  throw "For safety, the selected model must be inside the Wicked Code models directory."
}
if (-not (Test-Path -LiteralPath $modelFull -PathType Leaf) -or [IO.Path]::GetExtension($modelFull) -ine ".gguf") {
  throw "Select an existing .gguf model file."
}

# Validate the GGUF container header before launching the inference runtime.
# GGUF v2/v3 headers contain a 4-byte magic, version, tensor count and
# metadata count. This catches HTML error pages, Git LFS pointers, truncated
# downloads, and unsupported container versions without loading model weights.
$fileInfo = Get-Item -LiteralPath $modelFull
if ($fileInfo.Length -lt 24) {
  throw "GGUF validation failed: the file is smaller than the minimum 24-byte GGUF header. Re-download the model."
}
$stream = [System.IO.File]::Open($modelFull, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::Read)
$reader = $null
try {
  $reader = [System.IO.BinaryReader]::new($stream)
  $magic = $reader.ReadBytes(4)
  if ($magic.Length -ne 4 -or [System.Text.Encoding]::ASCII.GetString($magic) -cne "GGUF") {
    throw "GGUF validation failed: invalid file signature. The file may be an HTML response, Git LFS pointer, or incomplete download."
  }
  $version = $reader.ReadUInt32()
  $tensorCount = $reader.ReadUInt64()
  $metadataCount = $reader.ReadUInt64()
  if ($version -lt 2 -or $version -gt 3) {
    throw "GGUF validation failed: unsupported container version $version. Install a newer llama.cpp runtime or select a compatible GGUF."
  }
  if ($tensorCount -eq 0 -or $tensorCount -gt 1000000 -or $metadataCount -eq 0 -or $metadataCount -gt 1000000) {
    throw "GGUF validation failed: header tensor or metadata counts are implausible. Re-download and verify the model file."
  }
  Write-Output "GGUF_HEADER_OK|version=$version|tensors=$tensorCount|metadata=$metadataCount|bytes=$($fileInfo.Length)"
} finally {
  if ($reader) { $reader.Dispose() } else { $stream.Dispose() }
}

# Inspect only bounded GGUF metadata; tensor payloads are never read.
$inspector = Join-Path $env:LOCALAPPDATA "WickedCode\scripts\inspect-gguf.ps1"
if (Test-Path -LiteralPath $inspector -PathType Leaf) {
  $inspectionOutput = @(& powershell.exe -NoProfile -ExecutionPolicy Bypass -File $inspector -ModelPath $modelFull 2>&1)
  if ($LASTEXITCODE -ne 0) {
    $inspectionError = ($inspectionOutput -join [Environment]::NewLine)
    throw "GGUF metadata inspection failed. Re-download the model or use a compatible GGUF. Details: $inspectionError"
  }
  $inspectionLine = $inspectionOutput | Where-Object { "$_" -like "GGUF_INSPECTION_JSON:*" } | Select-Object -Last 1
  if ($inspectionLine) {
    try {
      $inspection = ("$inspectionLine" -replace '^GGUF_INSPECTION_JSON:', '') | ConvertFrom-Json
      Write-Output "GGUF_METADATA|architecture=$($inspection.architecture)|context=$($inspection.contextLength)|layers=$($inspection.blockCount)|embedding=$($inspection.embeddingLength)"
      if ($inspection.contextLength -and $Context -gt [int]$inspection.contextLength) {
        Write-Warning "Requested context ($Context) exceeds the model's GGUF metadata context length ($($inspection.contextLength)); llama.cpp may reject or clamp this setting."
      }
    } catch {
      throw "GGUF metadata inspector returned invalid output: $($_.Exception.Message)"
    }
  } else {
    throw "GGUF metadata inspector returned no structured result."
  }
} else {
  Write-Warning "GGUF metadata inspector is missing; continuing with header-only validation."
}
if ($state -and $state.pid) {
  $existing = Get-CimInstance Win32_Process -Filter "ProcessId = $([int]$state.pid)" -ErrorAction SilentlyContinue
  $ownsRuntime = $existing -and $existing.ExecutablePath -and ([IO.Path]::GetFullPath($existing.ExecutablePath) -ieq [IO.Path]::GetFullPath($exe))
  if ($ownsRuntime -and (Test-ServerHealth -CheckPort ([int]$state.port) -ExpectedProcessId ([int]$state.pid))) {
    throw "Wicked Code's local inference server is already running on port $($state.port). Stop it before starting another."
  }
}

$arguments = @(
  "--model", ('"' + $modelFull + '"'),
  "--host", "127.0.0.1",
  "--port", "$Port",
  "--ctx-size", "$Context",
  "--n-gpu-layers", "$GpuLayers",
  "--threads", "$Threads",
  "--batch-size", "$BatchSize",
  "--ubatch-size", "$UbatchSize",
  "--alias", "wicked-local",
  "--parallel", "1"
)
if (-not [string]::IsNullOrWhiteSpace($TensorSplit)) {
  $arguments += @("--tensor-split", (($splitValues | ForEach-Object { $_.ToString("0.################", [Globalization.CultureInfo]::InvariantCulture) }) -join ","))
}
if (Test-Path -LiteralPath $logFile) { Remove-Item -LiteralPath $logFile -Force }
$process = Start-Process -FilePath $exe -ArgumentList $arguments -WorkingDirectory $runtimeRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput $logFile -RedirectStandardError ($logFile + ".err")
$record = [ordered]@{
  pid = $process.Id
  port = $Port
  model = $modelFull
  context = $Context
  gpuLayers = $GpuLayers
  threads = $Threads
  batchSize = $BatchSize
  ubatchSize = $UbatchSize
  backend = $effectiveBackend
  tensorSplit = $TensorSplit
  devices = $deviceReport.output
  startedAtUtc = [DateTime]::UtcNow.ToString("o")
  executable = $exe
}
$record | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $stateFile -Encoding UTF8
$healthy = $false
for ($i = 0; $i -lt 60; $i++) {
  Start-Sleep -Seconds 1
  $process.Refresh()
  if ($process.HasExited) {
    Remove-Item -LiteralPath $stateFile -Force -ErrorAction SilentlyContinue
    throw ("llama-server exited during startup (exit code $($process.ExitCode)). " + (Get-StartupFailureSummary))
  }
  if (Test-ServerHealth -CheckPort $Port -ExpectedProcessId $process.Id) { $healthy = $true; break }
}
if (-not $healthy) {
  Stop-Process -Id $process.Id -Force -ErrorAction SilentlyContinue
  for ($wait = 0; $wait -lt 10; $wait++) {
    if (-not (Get-Process -Id $process.Id -ErrorAction SilentlyContinue)) { break }
    Start-Sleep -Milliseconds 200
  }
  Remove-Item -LiteralPath $stateFile -Force -ErrorAction SilentlyContinue
  throw ("llama-server did not become healthy within 60 seconds. " + (Get-StartupFailureSummary))
}
Write-Output "RUNNING|$modelFull|$Port|$($process.Id)|backend=$effectiveBackend"
Write-Output "OpenAI-compatible endpoint: http://127.0.0.1:$Port/v1"
