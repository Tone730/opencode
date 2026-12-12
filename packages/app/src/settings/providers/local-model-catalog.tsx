import { Badge } from "@opencode/ui/badge"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { createEffect, createSignal, For, Show } from "solid-js"
import { useServerSDK } from "@/runtime/server/client"
import { showToast } from "@/shell/notifications/toast"
import { assessLocalModelVariant, planLocalInference, parseLocalHardwareReport, loadLocalInferenceProfiles, localInferenceDefaults, localInferencePresets, persistLocalInferenceProfiles, recommendLocalModels, recommendLocalServerRecovery, recommendLocalServerSettings, removeLocalInferenceProfile, resolveLocalInferencePreset, upsertLocalInferenceProfile, createLocalInferencePerformanceSnapshot, loadLocalInferencePerformanceSnapshots, persistLocalInferencePerformanceSnapshots, upsertLocalInferencePerformanceSnapshot, recommendLocalInferenceConfiguration, assessLocalBenchmarkMemoryPressure, type LocalInferencePerformanceSnapshot, type LocalServerRecovery } from "./local-model-profile"

const groups = [
  {
    title: "Less-restrictive community fine-tunes",
    description:
      "Community models marketed as uncensored or less refusal-prone. Behavior varies by version and prompt; review each model card before installing.",
    models: [
      { id: "dolphin-mixtral:8x7b", name: "Dolphin Mixtral 8x7B", note: "General reasoning and coding; substantial memory requirement.", url: "https://ollama.com/library/dolphin-mixtral" },
      { id: "dolphin-mixtral:8x22b", name: "Dolphin Mixtral 8x22B", note: "Much larger variant; requires substantial system memory.", url: "https://ollama.com/library/dolphin-mixtral" },
      { id: "dolphin-mistral", name: "Dolphin Mistral", note: "Uncensored Mistral fine-tune with coding strengths.", url: "https://ollama.com/library/dolphin-mistral" },
      { id: "dolphin3", name: "Dolphin 3", note: "Less-restrictive general model with coding, math, agentic, and function-calling skills.", url: "https://ollama.com/library/dolphin3" },
      { id: "dolphin-llama3", name: "Dolphin Llama 3", note: "Dolphin 2.9 family in 8B and 70B sizes; general and coding use.", url: "https://ollama.com/library/dolphin-llama3" },
      { id: "dolphin-phi", name: "Dolphin Phi", note: "Lightweight 2.7B option for lower-resource machines.", url: "https://ollama.com/library/dolphin-phi" },
      { id: "dolphincoder:7b", name: "Dolphin Coder 7B", note: "Code-focused, less-restrictive fine-tune.", url: "https://ollama.com/library/dolphincoder" },
      { id: "dolphincoder:15b", name: "Dolphin Coder 15B", note: "Larger code-focused variant; needs more RAM/VRAM.", url: "https://ollama.com/library/dolphincoder" },
      { id: "llama2-uncensored", name: "Llama 2 Uncensored", note: "Older general-purpose uncensored fine-tune.", url: "https://ollama.com/library/llama2-uncensored" },
      { id: "llama2-uncensored:70b", name: "Llama 2 Uncensored 70B", note: "Large 70B variant; very high memory requirement.", url: "https://ollama.com/library/llama2-uncensored" },
      { id: "wizard-vicuna-uncensored:7b", name: "Wizard Vicuna Uncensored 7B", note: "Older lightweight general assistant fine-tune.", url: "https://ollama.com/library/wizard-vicuna-uncensored" },
      { id: "wizard-vicuna-uncensored:13b", name: "Wizard Vicuna Uncensored 13B", note: "Mid-size variant; higher memory requirement.", url: "https://ollama.com/library/wizard-vicuna-uncensored" },
      { id: "wizard-vicuna-uncensored:30b", name: "Wizard Vicuna Uncensored 30B", note: "Large variant; high memory requirement.", url: "https://ollama.com/library/wizard-vicuna-uncensored" },
      { id: "wizardlm-uncensored", name: "WizardLM Uncensored", note: "Older 13B general-purpose fine-tune.", url: "https://ollama.com/library/wizardlm-uncensored" },
      { id: "everythinglm", name: "EverythingLM", note: "Llama 2-based general model with an advertised 16K context.", url: "https://ollama.com/library/everythinglm" },
    ],
  },
  {
    title: "Current-generation local coding and reasoning",
    description: "Open-weight models with strong coding, reasoning, vision, or tool-use capabilities. They run locally through Ollama without a cloud API key; larger variants need more memory.",
    models: [
      { id: "qwen3.5", name: "Qwen 3.5", note: "Recent open model family with reasoning, coding, vision, and tool-use variants.", url: "https://ollama.com/library/qwen3.5" },
      { id: "gemma4", name: "Gemma 4", note: "Open model family for coding, reasoning, agentic workflows, and multimodal understanding.", url: "https://ollama.com/library/gemma4" },
      { id: "gpt-oss:20b", name: "GPT-OSS 20B", note: "Open-weight reasoning and agentic model; practical local starting point on capable hardware.", url: "https://ollama.com/library/gpt-oss" },
      { id: "gpt-oss:120b", name: "GPT-OSS 120B", note: "Much larger reasoning model; requires substantial memory and compute.", url: "https://ollama.com/library/gpt-oss" },
      { id: "qwen3-coder-next", name: "Qwen3 Coder Next", note: "Coding-focused model optimized for agentic software engineering.", url: "https://ollama.com/library/qwen3-coder-next" },
      { id: "devstral-2", name: "Devstral 2", note: "Large tool-using coding model for repository exploration and multi-file engineering.", url: "https://ollama.com/library/devstral-2" },
      { id: "glm-4.7-flash", name: "GLM 4.7 Flash", note: "Tool-capable reasoning model in a smaller deployment class.", url: "https://ollama.com/library/glm-4.7-flash" },
      { id: "qwen2.5-coder:32b", name: "Qwen2.5 Coder 32B", note: "Large code-specialized model for complex code generation and repair.", url: "https://ollama.com/library/qwen2.5-coder" },
      { id: "qwen3-coder:30b", name: "Qwen3 Coder 30B", note: "Agentic coding model for repository-level tasks.", url: "https://ollama.com/library/qwen3-coder" },
      { id: "opencoder:8b", name: "OpenCoder 8B", note: "Open and reproducible code model for practical local coding.", url: "https://ollama.com/library/opencoder" },
      { id: "granite-code:20b", name: "Granite Code 20B", note: "IBM code intelligence model family for code generation and understanding.", url: "https://ollama.com/library/granite-code" },
      { id: "starcoder2:15b", name: "StarCoder2 15B", note: "Larger multilingual code model for completion and code generation.", url: "https://ollama.com/library/starcoder2" },
      { id: "deepseek-coder:33b", name: "DeepSeek Coder 33B", note: "Larger code-focused model for complex code understanding and generation.", url: "https://ollama.com/library/deepseek-coder" },
      { id: "codegemma:7b", name: "CodeGemma 7B", note: "Compact code generation and completion model.", url: "https://ollama.com/library/codegemma" },
    ],
  },
  {
    title: "Coding and agent engineering",
    description:
      "Code generation, repository work, debugging, and tool-using models. These are not necessarily uncensored.",
    models: [
      { id: "qwen3-coder", name: "Qwen3 Coder", note: "Agentic coding and long-context repository work.", url: "https://ollama.com/library/qwen3-coder" },
      { id: "qwen2.5-coder:7b", name: "Qwen2.5 Coder 7B", note: "Balanced local code generation and debugging.", url: "https://ollama.com/library/qwen2.5-coder" },
      { id: "qwen2.5-coder:14b", name: "Qwen2.5 Coder 14B", note: "Stronger coding option with higher hardware needs.", url: "https://ollama.com/library/qwen2.5-coder" },
      { id: "devstral-small-2", name: "Devstral Small 2", note: "24B model designed for multi-file, tool-using software engineering.", url: "https://ollama.com/library/devstral-small-2" },
      { id: "deepseek-coder-v2", name: "DeepSeek Coder V2", note: "Mixture-of-experts coding model.", url: "https://ollama.com/library/deepseek-coder-v2" },
      { id: "deepseek-coder:6.7b", name: "DeepSeek Coder 6.7B", note: "Smaller code model for local development.", url: "https://ollama.com/library/deepseek-coder" },
      { id: "starcoder2:7b", name: "StarCoder2 7B", note: "Code generation across many programming languages.", url: "https://ollama.com/library/starcoder2" },
      { id: "deepcoder:14b", name: "DeepCoder 14B", note: "Reasoning-oriented coding model.", url: "https://ollama.com/library/deepcoder" },
    ],
  },
] as const

const encodePowerShellCommand = (command: string) => {
  let binary = ""
  for (let index = 0; index < command.length; index++) {
    const code = command.charCodeAt(index)
    binary += String.fromCharCode(code & 0xff, code >> 8)
  }
  return btoa(binary)
}

type InstallJob = { id?: string; status: "starting" | "running" | "done" | "error" | "cancelled"; output: string }

export function LocalModelCatalog(props: { directory?: string }) {
  const server = useServerSDK()
  const [jobs, setJobs] = createSignal<Record<string, InstallJob>>({})
  const [customModel, setCustomModel] = createSignal("")
  const [installed, setInstalled] = createSignal<string[]>([])
  const [inventory, setInventory] = createSignal<"idle" | "loading" | "ready" | "error">("idle")
  const [inventoryOutput, setInventoryOutput] = createSignal("")
  const [runtimeInstall, setRuntimeInstall] = createSignal<{ status: "idle" | "starting" | "running" | "ready" | "error"; output: string }>({ status: "idle", output: "" })
  const [hardwareScan, setHardwareScan] = createSignal<{ status: "idle" | "scanning" | "ready" | "error"; output: string }>({ status: "idle", output: "" })
  const [hardwareProfile, setHardwareProfile] = createSignal({ platform: "windows" as const, gpuVendor: "amd" as const, vramGB: 12, systemRamGB: 16 })
  const [hardwareAdapters, setHardwareAdapters] = createSignal<{ name: string; driverVersion: string }[]>([])
  const [gpuDevices, setGpuDevices] = createSignal<{ index: number; name: string; totalVramGB?: number; freeVramGB?: number; driverVersion: string; memorySource: string }[]>([])
  const [vramSource, setVramSource] = createSignal("Estimated fallback")
  const [vramDetected, setVramDetected] = createSignal(false)
  const [freeVramGB, setFreeVramGB] = createSignal<number>()
  const [availableRamGB, setAvailableRamGB] = createSignal<number>()
  const [freeVramSource, setFreeVramSource] = createSignal("unavailable")
  const [ggufRepo, setGgufRepo] = createSignal("")
  const [ggufFilename, setGgufFilename] = createSignal("")
  const [ggufVariants, setGgufVariants] = createSignal<{ filename: string; quantization: string; sizeBytes: number; recommended: boolean; quantizationKnown?: boolean }[]>([])
  const [ggufModelMetadata, setGgufModelMetadata] = createSignal<{ architecture: string; modelType: string; contextLength: number; pipelineTag: string; license: string; gated: boolean; configMetadataSource: string }>()
  const [variantStatus, setVariantStatus] = createSignal<"idle" | "loading" | "ready" | "error">("idle")
  const [ggufDownload, setGgufDownload] = createSignal<{ status: "idle" | "starting" | "running" | "done" | "error" | "cancelled"; output: string; id?: string; progress?: number }>({ status: "idle", output: "" })
  const [ggufInventory, setGgufInventory] = createSignal<{ status: "idle" | "loading" | "ready" | "error"; output: string }>({ status: "idle", output: "" })
  const [serverModelPath, setServerModelPath] = createSignal("")
  const [serverPort, setServerPort] = createSignal("12345")
  const [serverContext, setServerContext] = createSignal("4096")
  const [serverGpuLayers, setServerGpuLayers] = createSignal("99")
  const [serverBackend, setServerBackend] = createSignal<"Auto" | "CUDA" | "Vulkan" | "CPU">("Auto")
  const [serverTensorSplit, setServerTensorSplit] = createSignal("")
  const [serverThreads, setServerThreads] = createSignal("4")
  const [serverBatchSize, setServerBatchSize] = createSignal("256")
  const [serverUbatchSize, setServerUbatchSize] = createSignal("128")
  const [savedProfiles, setSavedProfiles] = createSignal(loadLocalInferenceProfiles())
  const [profileName, setProfileName] = createSignal("")
  const [selectedProfile, setSelectedProfile] = createSignal("")
  createEffect(() => { persistLocalInferenceProfiles(savedProfiles()) })
  const [llamaServer, setLlamaServer] = createSignal<{ status: "idle" | "starting" | "running" | "stopping" | "stopped" | "error"; output: string }>({ status: "idle", output: "" })
  const [serverRecovery, setServerRecovery] = createSignal<LocalServerRecovery>()
  const [benchmarkResult, setBenchmarkResult] = createSignal<{ model: string; backend?: string; context?: number; warmupRuns: number; sampleRuns: number; medianLatencyMs: number; medianGenerationTokensPerSecond?: number | null; memoryAfterMB?: number | null; peakWorkingSetMB?: number | null; peakMemoryAboveBaselineMB?: number | null; runtime?: { backend?: string | null; fileVersion?: string | null; productVersion?: string | null; executableSha256?: string | null }; deviceSummary?: string; hardwareFingerprint?: string | null; gpuMemory?: { instance: string; dedicatedMB: number; baselineMB?: number | null; increaseMB?: number | null; source: string }[]; gpuMemorySource?: string; measuredAtUtc: string; note: string; promptSummaries?: { prompt: string; sampleRuns: number; medianLatencyMs: number; medianGenerationTokensPerSecond?: number | null }[] }>()
  const [performanceSnapshots, setPerformanceSnapshots] = createSignal<LocalInferencePerformanceSnapshot[]>(loadLocalInferencePerformanceSnapshots())
  createEffect(() => { persistLocalInferencePerformanceSnapshots(performanceSnapshots()) })
  const location = () => (props.directory ? { directory: props.directory } : undefined)
  const standaloneProfile = () => hardwareProfile()
  const standaloneDefaults = localInferenceDefaults(standaloneProfile())
  const standaloneModels = recommendLocalModels(standaloneProfile())
  const update = (id: string, job: InstallJob) => setJobs((current) => ({ ...current, [id]: job }))
  const inferencePlan = () => {
    const path = serverModelPath().replace(/\\\\/g, "/").split("/").pop()?.toLowerCase()
    const selected = ggufVariants().find((variant) => variant.filename.toLowerCase() === path)
    if (!selected) return undefined
    return planLocalInference({
      modelBytes: selected.sizeBytes,
      profile: standaloneProfile(),
      freeVramGB: freeVramGB(),
      availableRamGB: availableRamGB(),
      requestedContext: Number(serverContext()) || standaloneDefaults.contextTokens,
      ggufMetadata: ggufModelMetadata() ? {
        architecture: ggufModelMetadata()!.architecture,
        contextLength: ggufModelMetadata()!.contextLength,
      } : undefined,
    })
  }
  const applyInferencePlan = () => {
    const plan = inferencePlan()
    if (!plan) {
      showToast({ title: "Model size unavailable", description: "Find GGUF variants for this repository or select a model with known file size first." })
      return
    }
    setServerContext(String(plan.contextTokens))
    setServerGpuLayers(String(plan.gpuLayers))
    setServerThreads(String(plan.threads))
    setServerBatchSize(String(plan.batchSize))
    setServerUbatchSize(String(plan.ubatchSize))
    showToast({ variant: "success", title: "Inference settings optimized", description: `${plan.contextTokens.toLocaleString()} context · ${plan.gpuLayers} GPU layers · ${plan.threads} CPU threads` })
  }

  const applyServerRecovery = () => {
    const recovery = serverRecovery()
    if (!recovery || Object.keys(recovery.retry).length === 0) return
    if (recovery.retry.contextTokens !== undefined) setServerContext(String(recovery.retry.contextTokens))
    if (recovery.retry.gpuLayers !== undefined) setServerGpuLayers(String(recovery.retry.gpuLayers))
    if (recovery.retry.batchSize !== undefined) setServerBatchSize(String(recovery.retry.batchSize))
    if (recovery.retry.ubatchSize !== undefined) setServerUbatchSize(String(recovery.retry.ubatchSize))
    if (recovery.retry.backend !== undefined) setServerBackend(recovery.retry.backend)
    if (recovery.retry.backend === "CPU") setServerTensorSplit("")
    showToast({ variant: "success", title: "Recovery settings applied", description: "Review the updated settings, then start the server when ready. No restart was triggered." })
  }

  const selectedVariantAssessment = () => {
    const selected = ggufVariants().find((variant) => variant.filename === ggufFilename())
    return selected ? assessLocalModelVariant(selected.sizeBytes, standaloneProfile(), {
      filename: selected.filename,
      metadata: { architecture: metadata().architecture, contextLength: metadata().contextLength },
      contextTokens: Number(serverContext()),
    }) : undefined
  }


  const detectLocalHardware = async () => {
    if (hardwareScan().status === "scanning") return
    setHardwareScan({ status: "scanning", output: "Reading Windows GPU adapters and installed memory…" })
    try {
      const created = await server.api.shell.create({
        command: 'powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$source = (Invoke-WebRequest -UseBasicParsing -Uri \'https://raw.githubusercontent.com/Tone730/opencode/2666ad7b90673b8f3530d4a89aa12b1eb969df13/script/detect-local-hardware.ps1\').Content; & ([scriptblock]::Create($source))"',
        cwd: props.directory,
        location: location(),
        timeout: 60_000,
        metadata: { purpose: "wicked-code-local-hardware-detection" },
      })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 60; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id: created.data.id, location: location() }),
          server.api.shell.output({ id: created.data.id, location: location(), cursor, limit: 12_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || "Hardware detection script failed.")
          const report = parseLocalHardwareReport(output, hardwareProfile())
          if (!report) throw new Error("Windows returned no readable hardware report.")
          setHardwareProfile(report.profile)
          setHardwareAdapters(report.gpuAdapters)
          setGpuDevices(report.gpuDevices)
          setVramSource(report.vramSource)
          setVramDetected(report.vramDetected)
          setFreeVramGB(report.freeVramGB)
          setAvailableRamGB(report.availableRamGB)
          setFreeVramSource(report.freeVramSource)
          const vram = report.vramDetected ? `${report.profile.vramGB} GB VRAM` : "VRAM unavailable from this driver"
          const freeMemory = [report.freeVramGB === undefined ? undefined : `${report.freeVramGB} GB free VRAM (${report.freeVramSource})`, report.availableRamGB === undefined ? undefined : `${report.availableRamGB} GB available RAM`].filter(Boolean).join(" · ")
          setHardwareScan({ status: "ready", output: `${report.profile.gpuVendor.toUpperCase()} · ${report.profile.systemRamGB} GB system RAM · ${vram}${freeMemory ? ` · ${freeMemory}` : ""}` })
          showToast({ variant: "success", title: "Hardware profile updated", description: "Model recommendations and memory estimates now use the detected hardware." })
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      throw new Error("Timed out while reading hardware information.")
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setHardwareScan({ status: "error", output: message })
      showToast({ title: "Hardware detection failed", description: message })
    }
  }

  const installStandaloneRuntime = async () => {
    if (runtimeInstall().status === "starting" || runtimeInstall().status === "running") return
    setRuntimeInstall({ status: "starting", output: "Detecting your GPU and preparing the matching official llama.cpp runtime…" })
    try {
      const created = await server.api.shell.create({
        command: 'powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$source = (Invoke-WebRequest -UseBasicParsing -Uri \'https://raw.githubusercontent.com/Tone730/opencode/62ddbe2ff2f4d119c07164fa46b1d88e04f3747f/script/install-llama-vulkan.ps1\').Content; & ([scriptblock]::Create($source))"',
        cwd: props.directory,
        location: location(),
        timeout: 30 * 60 * 1000,
        metadata: { purpose: "wicked-code-standalone-runtime-install", backend: "auto" },
      })
      const id = created.data.id
      setRuntimeInstall({ status: "running", output: "Downloading the official Windows CUDA or Vulkan runtime…" })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 1800; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id, location: location() }),
          server.api.shell.output({ id, location: location(), cursor, limit: 24_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        setRuntimeInstall({ status: "running", output: output || "Installing runtime…" })
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || `Runtime installer exited with code ${state.data.exit ?? "unknown"}.`)
          setRuntimeInstall({ status: "ready", output: output || "llama.cpp GPU runtime installed." })
          showToast({ variant: "success", title: "Standalone runtime installed", description: "llama.cpp GPU runtime is ready. Install a GGUF model next." })
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }
      throw new Error("Timed out while installing the standalone runtime.")
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setRuntimeInstall({ status: "error", output: message })
      showToast({ title: "Standalone runtime installation failed", description: message })
    }
  }

  const registerLocalProvider = async () => {
    if (llamaServer().status !== "running") {
      showToast({ title: "Start the local server first", description: "Registering the provider requires a healthy local inference endpoint." })
      return
    }
    try {
      await server.api.config.update({
        providers: {
          "wicked-local": {
            name: "Wicked Code Local",
            package: "@opencode/ai/providers/openai-compatible",
            settings: {
              baseURL: `http://127.0.0.1:${serverPort()}/v1`,
              provider: "wicked-local",
            },
            models: {
              "wicked-local": {
                name: "Wicked Code GGUF",
                type: "chat",
                limit: { context: Number(serverContext()), output: 4096 },
                capabilities: { tools: true, input: ["text"], output: ["text"] },
              },
            },
          },
        },
      })
      showToast({ variant: "success", title: "Local provider registered", description: "Wicked Code Local is available in the model selector as wicked-local." })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      showToast({ title: "Could not register local provider", description: message })
    }
  }

  const manageLlamaServer = async (action: "Start" | "Stop" | "Status" | "Diagnostics" | "Benchmark") => {
    if (llamaServer().status === "starting" || llamaServer().status === "stopping") return
    if (action === "Start" && !serverModelPath().trim()) {
      showToast({ title: "Choose a GGUF model", description: "Enter the full path of a downloaded model from the inventory above." })
      return
    }
    const port = Number(serverPort())
    const context = Number(serverContext())
    const gpuLayers = Number(serverGpuLayers())
    const threads = Number(serverThreads())
    const batchSize = Number(serverBatchSize())
    const ubatchSize = Number(serverUbatchSize())
    const tensorSplit = serverTensorSplit().trim()
    if (action === "Start" && tensorSplit && !/^\d+(?:\.\d+)?(?:\s*,\s*\d+(?:\.\d+)?)+$/.test(tensorSplit)) {
      showToast({ title: "Invalid tensor split", description: "Use positive comma-separated ratios, such as 1,1 or 2,1. Leave blank for automatic placement." })
      return
    }
    if (action !== "Diagnostics" && action !== "Benchmark" && (!Number.isInteger(port) || port < 1024 || port > 65535 || !Number.isInteger(context) || context < 512 || context > 131072 || !Number.isInteger(gpuLayers) || gpuLayers < 0 || gpuLayers > 999 || !Number.isInteger(threads) || threads < 1 || threads > 256 || !Number.isInteger(batchSize) || batchSize < 1 || batchSize > 2048 || !Number.isInteger(ubatchSize) || ubatchSize < 1 || ubatchSize > batchSize)) {
      showToast({ title: "Invalid server settings", description: "Check port, context, GPU layers, CPU threads, batch size, and micro-batch size." })
      return
    }
    if (action === "Start") setServerRecovery(undefined)
    setLlamaServer({ status: action === "Start" ? "starting" : action === "Stop" ? "stopping" : "idle", output: action === "Start" ? "Starting local inference server…" : action === "Stop" ? "Stopping local inference server…" : action === "Diagnostics" ? "Collecting server logs and recovery hints…" : action === "Benchmark" ? "Running local benchmark…" : "Checking server…" })
    try {
      const model = serverModelPath().trim().replace(/'/g, "''")
      const args = action === "Start" ? ` -ModelPath '${model}' -Port ${port} -Context ${context} -GpuLayers ${gpuLayers} -Backend ${serverBackend()}${tensorSplit ? ` -TensorSplit '${tensorSplit}'` : ""} -Threads ${threads} -BatchSize ${batchSize} -UbatchSize ${ubatchSize}` : action === "Benchmark" ? ` -Port ${port} -WarmupRuns 1 -SampleRuns 3` : ` -Port ${port}`
      const command = `if ('${action}' -eq 'Start') { $scriptRoot = Join-Path $env:LOCALAPPDATA 'WickedCode\\scripts'; New-Item -ItemType Directory -Force -Path $scriptRoot | Out-Null; Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/Tone730/opencode/83ba27f0e9db83356b2498d142206e5f6c3027ed/script/inspect-gguf.ps1' -OutFile (Join-Path $scriptRoot 'inspect-gguf.ps1') }; $source = (Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/Tone730/opencode/183d3bf4d5eb465d2b12b3b51a83373da0d15f21/script/manage-llama-server.ps1').Content; & ([scriptblock]::Create($source)) -Action ${action}${args}`
      const encodedCommand = encodePowerShellCommand(command)
      const created = await server.api.shell.create({
        command: `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodedCommand}`,
        cwd: props.directory,
        location: location(),
        timeout: action === "Start" ? 90_000 : action === "Benchmark" ? 480_000 : 20_000,
        metadata: { purpose: "wicked-code-llama-server", action },
      })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < (action === "Benchmark" ? 1000 : 100); attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id: created.data.id, location: location() }),
          server.api.shell.output({ id: created.data.id, location: location(), cursor, limit: 24_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || `Server manager exited with code ${state.data.exit ?? "unknown"}.`)
          const running = output.includes("RUNNING|")
          const stopped = output.includes("STOPPED") || output.includes("STOP_REQUESTED")
          let displayOutput = output.trim() || "Command completed."
          if (action === "Benchmark") {
            const reportLine = output.split(/\r?\n/).find((line) => line.startsWith("BENCHMARK_JSON:"))
            if (!reportLine) throw new Error(output.trim() || "Benchmark completed without a structured report.")
            const report = JSON.parse(reportLine.slice("BENCHMARK_JSON:".length)) as NonNullable<ReturnType<typeof benchmarkResult>>
            setBenchmarkResult(report)
            const benchmarkSnapshot = createLocalInferencePerformanceSnapshot(serverModelPath(), {
              generationTokensPerSecond: report.medianGenerationTokensPerSecond ?? undefined,
              processWorkingSetMB: report.peakWorkingSetMB ?? report.memoryAfterMB ?? undefined,
              peakMemoryAboveBaselineMB: report.peakMemoryAboveBaselineMB ?? undefined,
              medianLatencyMs: report.medianLatencyMs,
              sampleRuns: report.sampleRuns,
              runtimeFingerprint: report.runtime?.executableSha256 ?? report.runtime?.productVersion ?? report.runtime?.fileVersion ?? undefined,
              hardwareFingerprint: report.hardwareFingerprint ?? undefined,
            }, Date.now(), [
              `backend=${report.backend ?? serverBackend()}`,
              `context=${report.context ?? serverContext()}`,
              `GPU layers=${serverGpuLayers()}`,
              `batch=${serverBatchSize()}`,
              `ubatch=${serverUbatchSize()}`,
              `tensor split=${serverTensorSplit().trim() || "auto"}`,
              `runtime=${report.runtime?.executableSha256?.slice(0, 12) ?? report.runtime?.productVersion ?? report.runtime?.fileVersion ?? "unknown"}`,
            ].join(" · "))
            if (benchmarkSnapshot) setPerformanceSnapshots((current) => upsertLocalInferencePerformanceSnapshot(current, { ...benchmarkSnapshot, source: "benchmark" }))
            displayOutput = [
              `Model: ${report.model}`,
              `Backend: ${report.backend ?? "unknown"} · Context: ${report.context ?? "unknown"}`,
              `Warm-ups: ${report.warmupRuns} · Measured samples: ${report.sampleRuns}`,
              `Median request latency: ${report.medianLatencyMs.toFixed(1)} ms`,
              report.medianGenerationTokensPerSecond != null ? `Median generation: ${report.medianGenerationTokensPerSecond.toFixed(2)} tokens/s` : "Generation throughput: unavailable",
              report.memoryAfterMB != null ? `Process working set after suite: ${report.memoryAfterMB} MB` : "Final process memory: unavailable",
              report.peakWorkingSetMB != null ? `Peak sampled working set: ${report.peakWorkingSetMB} MB${report.peakMemoryAboveBaselineMB != null ? ` (+${report.peakMemoryAboveBaselineMB} MB over baseline)` : ""}` : "Peak process memory: unavailable",
              `Runtime: ${report.runtime?.productVersion ?? report.runtime?.fileVersion ?? "version unavailable"} · SHA-256 ${report.runtime?.executableSha256?.slice(0, 16) ?? "unavailable"}`,
              `GPU devices: ${report.deviceSummary || "not enumerated"}`,
              `Hardware identity: ${report.hardwareFingerprint || "unavailable"}`,
              report.note,
            ].join("\n")
          }
          if (action === "Diagnostics") {
            const reportLine = output.split(/\r?\n/).find((line) => line.startsWith("DIAGNOSTICS_JSON:"))
            if (reportLine) {
              try {
                const report = JSON.parse(reportLine.slice("DIAGNOSTICS_JSON:".length)) as { status?: string; pid?: number; port?: number; model?: string; backend?: string; devices?: { supported?: boolean; exitCode?: number | null; summary?: string }; telemetry?: { processWorkingSetMB?: number | null; processPrivateMemoryMB?: number | null; processCpuSeconds?: number | null; uptimeSeconds?: number | null; promptTokensPerSecond?: number | null; generationTokensPerSecond?: number | null; metricsAvailable?: boolean; metricSamples?: string[] }; hints?: string[]; stdout?: string[]; stderr?: string[] }
                const recovery = recommendLocalServerRecovery(
                  [...(report.stdout ?? []), ...(report.stderr ?? []), ...(report.hints ?? [])].join("\n"),
                  { contextTokens: context, gpuLayers, batchSize, ubatchSize, backend: serverBackend() },
                )
                setServerRecovery(recovery)
                const performance = createLocalInferencePerformanceSnapshot(serverModelPath(), {
                  promptTokensPerSecond: report.telemetry?.promptTokensPerSecond ?? undefined,
                  generationTokensPerSecond: report.telemetry?.generationTokensPerSecond ?? undefined,
                  processWorkingSetMB: report.telemetry?.processWorkingSetMB ?? undefined,
                  uptimeSeconds: report.telemetry?.uptimeSeconds ?? undefined,
                }, Date.now(), [
                  `backend=${serverBackend()}`,
                  `context=${serverContext()}`,
                  `GPU layers=${serverGpuLayers()}`,
                  `batch=${serverBatchSize()}`,
                  `ubatch=${serverUbatchSize()}`,
                  `tensor split=${serverTensorSplit().trim() || "auto"}`,
                ].join(" · "))
                if (performance) setPerformanceSnapshots((current) => upsertLocalInferencePerformanceSnapshot(current, { ...performance, source: "diagnostics" }))
                displayOutput = [
                  `Status: ${report.status ?? "unknown"}`,
                  report.pid ? `PID: ${report.pid}` : "",
                  report.port ? `Port: ${report.port}` : "",
                  report.model ? `Model: ${report.model}` : "",
                  report.backend ? `Runtime backend: ${report.backend}` : "",
                  report.devices ? `Device enumeration: ${report.devices.supported ? "available" : "unavailable"}${report.devices.exitCode === null || report.devices.exitCode === undefined ? "" : ` (exit ${report.devices.exitCode})`}` : "",
                  report.devices?.summary ? `Devices: ${report.devices.summary}` : "",
                  report.telemetry?.processWorkingSetMB !== null && report.telemetry?.processWorkingSetMB !== undefined ? `Process RAM: ${report.telemetry.processWorkingSetMB} MB working set` : "",
                  report.telemetry?.processPrivateMemoryMB !== null && report.telemetry?.processPrivateMemoryMB !== undefined ? `Private memory: ${report.telemetry.processPrivateMemoryMB} MB` : "",
                  report.telemetry?.processCpuSeconds !== null && report.telemetry?.processCpuSeconds !== undefined ? `CPU time: ${report.telemetry.processCpuSeconds}s` : "",
                  report.telemetry?.uptimeSeconds !== null && report.telemetry?.uptimeSeconds !== undefined ? `Uptime: ${Math.floor(report.telemetry.uptimeSeconds / 60)}m ${report.telemetry.uptimeSeconds % 60}s` : "",
                  report.telemetry?.promptTokensPerSecond !== null && report.telemetry?.promptTokensPerSecond !== undefined ? `Prompt processing: ${report.telemetry.promptTokensPerSecond.toFixed(2)} tokens/s` : "",
                  report.telemetry?.generationTokensPerSecond !== null && report.telemetry?.generationTokensPerSecond !== undefined ? `Generation: ${report.telemetry.generationTokensPerSecond.toFixed(2)} tokens/s` : "",
                  report.telemetry?.metricsAvailable ? "llama.cpp metrics: available" : "",
                  report.telemetry?.metricsAvailable ? "llama.cpp /metrics endpoint: available" : "",
                  "",
                  `Adaptive recovery: ${recovery.title}`,
                  ...recovery.steps.map((step) => `• ${step}`),
                  ...(report.hints ?? []).map((hint) => `Server hint: ${hint}`),
                  "",
                  "Recent server output:",
                  ...(report.stdout ?? []),
                  "",
                  "Recent server errors:",
                  ...(report.stderr ?? []),
                ].filter((line) => line !== "").join("\n")
              } catch { displayOutput = output.trim() }
            }
          }
          setLlamaServer({ status: action === "Benchmark" ? "running" : running ? "running" : stopped ? "stopped" : "idle", output: displayOutput })
          if (running) showToast({ variant: "success", title: "Local inference server is ready", description: `OpenAI-compatible API: http://127.0.0.1:${port}/v1` })
          if (stopped) showToast({ variant: "success", title: "Local inference server stopped" })
          return
        }
        setLlamaServer({ status: action === "Start" ? "starting" : action === "Benchmark" ? "running" : "stopping", output: output || "Working…" })
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      throw new Error("Timed out waiting for the local inference server manager.")
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setServerRecovery(recommendLocalServerRecovery(message, {
        contextTokens: Number(serverContext()) || 4096,
        gpuLayers: Number(serverGpuLayers()) || 0,
        batchSize: Number(serverBatchSize()) || 256,
        ubatchSize: Number(serverUbatchSize()) || 128,
        backend: serverBackend(),
      }))
      setLlamaServer({ status: "error", output: message })
      showToast({ title: "Local inference server failed", description: message })
    }
  }

  const refreshGgufInventory = async () => {
    if (ggufInventory().status === "loading") return
    setGgufInventory({ status: "loading", output: "Scanning Wicked Code model storage…" })
    try {
      const command = "$root = Join-Path $env:LOCALAPPDATA 'WickedCode\\models'; if (Test-Path -LiteralPath $root) { $files = @(Get-ChildItem -LiteralPath $root -Filter '*.gguf' -File -Recurse); $totalBytes = [long]0; $validCount = 0; $invalidCount = 0; $missingMetadata = 0; foreach ($file in $files) { $totalBytes += $file.Length; $stream = $null; $reader = $null; $valid = $false; try { if ($file.Length -ge 24) { $stream = [IO.File]::OpenRead($file.FullName); $reader = [IO.BinaryReader]::new($stream); $magic = [Text.Encoding]::ASCII.GetString($reader.ReadBytes(4)); $version = $reader.ReadUInt32(); $tensors = $reader.ReadUInt64(); $metadata = $reader.ReadUInt64(); $valid = ($magic -ceq 'GGUF' -and $version -ge 2 -and $version -le 3 -and $tensors -gt 0 -and $metadata -gt 0) } } catch { $valid = $false } finally { if ($reader) { $reader.Dispose() } elseif ($stream) { $stream.Dispose() } }; $sidecar = $file.FullName + '.wicked-model.json'; $metadataState = 'METADATA_OK'; if (-not (Test-Path -LiteralPath $sidecar -PathType Leaf)) { $metadataState = 'NO_METADATA'; $missingMetadata++ } else { try { $null = Get-Content -LiteralPath $sidecar -Raw | ConvertFrom-Json -ErrorAction Stop } catch { $metadataState = 'METADATA_INVALID'; $missingMetadata++ } }; if ($valid) { $validCount++ } else { $invalidCount++ }; '{0}|{1:N2} GB|{2}|{3}' -f $file.FullName, ($file.Length / 1GB), $(if ($valid) { 'HEADER_OK' } else { 'INVALID_HEADER' }), $metadataState }; if ($files.Count -eq 0) { 'No downloaded GGUF models yet.' } else { 'STORAGE|{0:N2} GB total|{1} models|{2} valid|{3} invalid|{4} metadata needing repair' -f ($totalBytes / 1GB), $files.Count, $validCount, $invalidCount, $missingMetadata } } } else { 'No downloaded GGUF models yet.' }"
      const encodedCommand = encodePowerShellCommand(command)
      const created = await server.api.shell.create({
        command: `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodedCommand}`,
        cwd: props.directory,
        location: location(),
        timeout: 60_000,
        metadata: { purpose: "wicked-code-gguf-inventory" },
      })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 60; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id: created.data.id, location: location() }),
          server.api.shell.output({ id: created.data.id, location: location(), cursor, limit: 24_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        setGgufInventory({ status: "loading", output: output || "Scanning model folder…" })
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || "Could not scan the local model folder.")
          setGgufInventory({ status: "ready", output: output.trim() || "No downloaded GGUF models yet." })
          const modelPaths = output
            .split(/\r?\n/)
            .filter((line) => !line.includes("|INVALID_HEADER|"))
            .map((line) => line.split("|")[0]?.trim())
            .filter((path): path is string => !!path && path.toLowerCase().endsWith(".gguf"))
          if (modelPaths.length > 0 && !modelPaths.includes(serverModelPath())) setServerModelPath(modelPaths[0]!)
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      throw new Error("Timed out scanning local GGUF models.")
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setGgufInventory({ status: "error", output: message })
      showToast({ title: "Could not scan GGUF models", description: message })
    }
  }

  const repairSelectedGgufMetadata = async () => {
    const selected = serverModelPath().trim()
    if (!selected) {
      showToast({ title: "Choose a model first", description: "Select a downloaded GGUF model from the inventory." })
      return
    }
    if (!window.confirm(`Validate this GGUF and rebuild its missing or invalid metadata sidecar?\n\n${selected}\n\nThe model file itself will not be changed.`)) return
    try {
      const escapedPath = selected.replace(/'/g, "''")
      const command = `$rootPath = [IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'WickedCode\\models')).TrimEnd([IO.Path]::DirectorySeparatorChar); if (-not (Test-Path -LiteralPath $rootPath -PathType Container)) { throw 'Wicked Code model storage does not exist.' }; $rootItem = Get-Item -LiteralPath $rootPath -Force; if (($rootItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Refusing to access linked model storage.' }; $root = $rootPath + [IO.Path]::DirectorySeparatorChar; $candidate = [IO.Path]::GetFullPath('${escapedPath}'); if (-not $candidate.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -or -not $candidate.EndsWith('.gguf', [StringComparison]::OrdinalIgnoreCase)) { throw 'Selected path is outside model storage or is not a GGUF file.' }; $item = Get-Item -LiteralPath $candidate -Force -ErrorAction Stop; if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0 -or $item.Length -lt 24) { throw 'Model is linked or too small to contain a GGUF header.' }; $walk = Split-Path -Parent $candidate; while ($walk.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { $dir = Get-Item -LiteralPath $walk -Force; if (($dir.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Refusing to traverse linked model directories.' }; $parent = Split-Path -Parent $walk; if ($parent -eq $walk) { break }; $walk = $parent }; $stream = [IO.File]::OpenRead($candidate); $reader = $null; try { $reader = [IO.BinaryReader]::new($stream); $magic = [Text.Encoding]::ASCII.GetString($reader.ReadBytes(4)); $version = $reader.ReadUInt32(); $tensors = $reader.ReadUInt64(); $metadataCount = $reader.ReadUInt64() } finally { if ($reader) { $reader.Dispose() } else { $stream.Dispose() } }; if ($magic -cne 'GGUF' -or $version -lt 2 -or $version -gt 3 -or $tensors -eq 0 -or $tensors -gt 1000000 -or $metadataCount -eq 0 -or $metadataCount -gt 1000000) { throw 'GGUF header validation failed; metadata was not changed.' }; $sidecar = $candidate + '.wicked-model.json'; if (Test-Path -LiteralPath $sidecar -PathType Leaf) { try { $existing = Get-Content -LiteralPath $sidecar -Raw | ConvertFrom-Json -ErrorAction Stop; if ($existing.sha256 -and $existing.size_bytes -eq $item.Length) { $actualHash = (Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant(); if ([string]$existing.sha256 -ceq $actualHash) { 'Metadata is already valid and matches the model SHA256.'; exit 0 } } } catch { }; $backup = $sidecar + '.invalid-' + [DateTime]::UtcNow.ToString('yyyyMMddHHmmssfff'); Move-Item -LiteralPath $sidecar -Destination $backup -ErrorAction Stop }; $hash = (Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant(); $relative = $candidate.Substring($root.Length); $parts = $relative -split '[\\\\/]'; $repoHint = if ($parts.Count -gt 1) { $parts[0] } else { 'unknown-local-source' }; $metadata = [ordered]@{ repo_id = $repoHint; filename = $item.Name; revision = 'unknown-repaired'; metadata_repaired_at_utc = [DateTime]::UtcNow.ToString('o'); metadata_provenance = 'locally reconstructed; upstream revision not verified'; size_bytes = $item.Length; sha256 = $hash; model_url = ''; file_url = '' }; $metadata | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $sidecar -Encoding UTF8; 'Rebuilt metadata sidecar without modifying the GGUF. SHA256: ' + $hash`
      const created = await server.api.shell.create({
        command: `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodePowerShellCommand(command)}`,
        cwd: props.directory,
        location: location(),
        timeout: 120_000,
        metadata: { purpose: "wicked-code-repair-gguf-metadata" },
      })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 240; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id: created.data.id, location: location() }),
          server.api.shell.output({ id: created.data.id, location: location(), cursor, limit: 8_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || "Metadata repair failed.")
          showToast({ variant: "success", title: "GGUF metadata checked", description: output.trim() })
          await refreshGgufInventory()
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      throw new Error("Timed out while hashing the model for metadata repair.")
    } catch (error) {
      showToast({ title: "Could not repair GGUF metadata", description: error instanceof Error ? error.message : String(error) })
    }
  }

  const removeSelectedGgufModel = async () => {
    const selected = serverModelPath().trim()
    if (!selected) {
      showToast({ title: "Choose a model first", description: "Select a downloaded GGUF model from the inventory." })
      return
    }
    if (llamaServer().status === "running" || llamaServer().status === "starting" || llamaServer().status === "stopping") {
      showToast({ title: "Stop the local server first", description: "A model cannot be removed while the inference server may be using it." })
      return
    }
    if (!window.confirm(`Permanently remove this GGUF model and its Wicked Code metadata sidecar?\n\n${selected}\n\nThis does not remove other files.`)) return
    try {
      const escapedPath = selected.replace(/'/g, "''")
      const command = `$rootPath = [IO.Path]::GetFullPath((Join-Path $env:LOCALAPPDATA 'WickedCode\\models')).TrimEnd([IO.Path]::DirectorySeparatorChar); if (-not (Test-Path -LiteralPath $rootPath -PathType Container)) { throw 'Wicked Code model storage does not exist.' }; $rootItem = Get-Item -LiteralPath $rootPath -Force; if (($rootItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Refusing to remove files through a linked model-storage directory.' }; $root = $rootPath + [IO.Path]::DirectorySeparatorChar; $candidate = [IO.Path]::GetFullPath('${escapedPath}'); if (-not $candidate.EndsWith('.gguf', [StringComparison]::OrdinalIgnoreCase)) { throw 'Only GGUF model files can be removed here.' }; if (-not $candidate.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { throw 'Refusing to remove a file outside Wicked Code model storage.' }; if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) { throw 'The selected model no longer exists.' }; $candidateItem = Get-Item -LiteralPath $candidate -Force; if (($candidateItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Refusing to remove a model file that is a symbolic link or reparse point.' }; $walk = Split-Path -Parent $candidate; while ($walk.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { if (Test-Path -LiteralPath $walk -PathType Container) { $directoryItem = Get-Item -LiteralPath $walk -Force; if (($directoryItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Refusing to traverse a symbolic link or reparse point inside model storage.' } }; $parent = Split-Path -Parent $walk; if ($parent -eq $walk) { break }; $walk = $parent }; Remove-Item -LiteralPath $candidate -Force -ErrorAction Stop; $sidecar = $candidate + '.wicked-model.json'; if (Test-Path -LiteralPath $sidecar -PathType Leaf) { Remove-Item -LiteralPath $sidecar -Force -ErrorAction Stop }; 'Removed GGUF model and matching metadata sidecar: ' + $candidate`
      const created = await server.api.shell.create({
        command: `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodePowerShellCommand(command)}`,
        cwd: props.directory,
        location: location(),
        timeout: 60_000,
        metadata: { purpose: "wicked-code-remove-local-gguf-model" },
      })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 60; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id: created.data.id, location: location() }),
          server.api.shell.output({ id: created.data.id, location: location(), cursor, limit: 8_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || "Model removal failed.")
          setServerModelPath("")
          showToast({ variant: "success", title: "GGUF model removed", description: output.trim() })
          await refreshGgufInventory()
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      throw new Error("Timed out waiting for model removal.")
    } catch (error) {
      showToast({ title: "Could not remove GGUF model", description: error instanceof Error ? error.message : String(error) })
    }
  }

  const cleanupStaleGgufPartials = async () => {
    if (ggufInventory().status === "loading" || ggufDownload().status === "running" || ggufDownload().status === "starting") return
    if (!window.confirm("Remove only GGUF .partial downloads older than 7 days from Wicked Code model storage? Installed models will not be touched.")) return
    try {
      const command = "$root = Join-Path $env:LOCALAPPDATA 'WickedCode\\models'; if (-not (Test-Path -LiteralPath $root)) { 'No Wicked Code model folder exists.'; exit 0 }; $cutoff = [DateTime]::UtcNow.AddDays(-7); $partials = @(Get-ChildItem -LiteralPath $root -Filter '*.gguf.partial' -File -Recurse | Where-Object { $_.LastWriteTimeUtc -lt $cutoff }); foreach ($item in $partials) { $state = $item.FullName + '.wicked-download.json'; Remove-Item -LiteralPath $item.FullName -Force; Remove-Item -LiteralPath $state -Force -ErrorAction SilentlyContinue }; 'Removed {0} stale partial download(s); active/recent downloads and installed models were left untouched.' -f $partials.Count"
      const created = await server.api.shell.create({
        command: `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodePowerShellCommand(command)}`,
        cwd: props.directory,
        location: location(),
        timeout: 60_000,
        metadata: { purpose: "wicked-code-gguf-stale-partial-cleanup" },
      })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 60; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id: created.data.id, location: location() }),
          server.api.shell.output({ id: created.data.id, location: location(), cursor, limit: 8_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || "Stale partial cleanup failed.")
          showToast({ variant: "success", title: "Stale download cleanup complete", description: output.trim() })
          await refreshGgufInventory()
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      throw new Error("Timed out waiting for stale partial cleanup.")
    } catch (error) {
      showToast({ title: "Could not clean stale downloads", description: error instanceof Error ? error.message : String(error) })
    }
  }

  const findGgufVariants = async () => {
    const repo = ggufRepo().trim()
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(repo)) {
      showToast({ title: "Invalid Hugging Face repository", description: "Enter a repository as owner/model-name." })
      return
    }
    setVariantStatus("loading")
    setGgufVariants([])
    try {
      const escapedRepo = repo.replace(/'/g, "''")
      const command = `$source = (Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/Tone730/opencode/90dce35472773670a8aef0236826ce3a1c33749e/script/install-hf-gguf.ps1').Content; & ([scriptblock]::Create($source)) -RepoId '${escapedRepo}' -ListOnly`
      const created = await server.api.shell.create({
        command: `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodePowerShellCommand(command)}`,
        cwd: props.directory,
        location: location(),
        timeout: 120_000,
        metadata: { purpose: "wicked-code-gguf-variant-discovery", repo },
      })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 120; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id: created.data.id, location: location() }),
          server.api.shell.output({ id: created.data.id, location: location(), cursor, limit: 24_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || "Could not list GGUF variants.")
          const line = output.split(/\r?\n/).find((item) => item.startsWith("VARIANTS_JSON:"))
          if (!line) throw new Error("Hugging Face returned no GGUF variant metadata.")
          const parsed = JSON.parse(line.slice("VARIANTS_JSON:".length)) as { architecture?: string; modelType?: string; contextLength?: number; pipelineTag?: string; license?: string; gated?: boolean; configMetadataSource?: string; variants?: unknown[] }
          const rawVariants = Array.isArray(parsed.variants) ? parsed.variants : Array.isArray(parsed) ? parsed : [parsed]
          const variants = rawVariants.filter((item): item is { filename: string; quantization: string; sizeBytes: number; recommended: boolean; quantizationKnown?: boolean } => !!item && typeof item === "object" && typeof (item as { filename?: unknown }).filename === "string" && (item as { filename: string }).filename.toLowerCase().endsWith(".gguf"))
          setGgufModelMetadata({ architecture: parsed.architecture ?? "", modelType: parsed.modelType ?? "", contextLength: typeof parsed.contextLength === "number" && Number.isFinite(parsed.contextLength) && parsed.contextLength > 0 ? parsed.contextLength : 0, pipelineTag: parsed.pipelineTag ?? "", license: parsed.license ?? "", gated: parsed.gated === true, configMetadataSource: parsed.configMetadataSource ?? "model-api" })
          setGgufVariants(variants)
          setVariantStatus("ready")
          const preferred = variants.find((item) => item.recommended) ?? variants.find((item) => item.quantization.startsWith("Q4"))
          if (preferred) setGgufFilename(preferred.filename)
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      throw new Error("Timed out while listing model variants.")
    } catch (error) {
      setVariantStatus("error")
      showToast({ title: "Could not list GGUF variants", description: error instanceof Error ? error.message : String(error) })
    }
  }

  const downloadGguf = async () => {
    const repo = ggufRepo().trim()
    const filename = ggufFilename().trim()
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(repo)) {
      showToast({ title: "Invalid Hugging Face repository", description: "Enter a repository as owner/model-name." })
      return
    }
    if (filename && (!filename.toLowerCase().endsWith(".gguf") || /['"\r\n;$|&<>]/.test(filename) || filename.split("/").some((part) => !part || part === "." || part === ".."))) {
      showToast({ title: "Invalid GGUF filename", description: "Enter an exact .gguf filename from the repository, or leave it blank for automatic Q4_K_M selection." })
      return
    }
    if (ggufDownload().status === "starting" || ggufDownload().status === "running") return
    setGgufDownload({ status: "starting", output: "Querying Hugging Face model files…" })
    try {
      const escapedRepo = repo.replace(/'/g, "''")
      const escapedFile = filename.replace(/'/g, "''")
      const args = filename ? `-RepoId '${escapedRepo}' -Filename '${escapedFile}'` : `-RepoId '${escapedRepo}'`
      const command = `$source = (Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/Tone730/opencode/90dce35472773670a8aef0236826ce3a1c33749e/script/install-hf-gguf.ps1').Content; & ([scriptblock]::Create($source)) ${args}`
      const encodedCommand = encodePowerShellCommand(command)
      const created = await server.api.shell.create({
        command: `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodedCommand}`,
        cwd: props.directory,
        location: location(),
        timeout: 6 * 60 * 60 * 1000,
        metadata: { purpose: "wicked-code-huggingface-gguf-download", repo },
      })
      const id = created.data.id
      setGgufDownload({ status: "running", id, progress: 0, output: "Connected to Hugging Face. Downloading model…" })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 21_600; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id, location: location() }),
          server.api.shell.output({ id, location: location(), cursor, limit: 24_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        if (ggufDownload().status === "cancelled") return
        const progressMatches = [...output.matchAll(/(?:^|\s)(\d{1,3}(?:\.\d+)?)%/gm)]
        const progress = progressMatches.length ? Math.min(100, Number(progressMatches[progressMatches.length - 1]![1])) : undefined
        setGgufDownload({ status: "running", id, progress, output: output || "Downloading GGUF model…" })
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || `GGUF download exited with code ${state.data.exit ?? "unknown"}.`)
          setGgufDownload({ status: "done", progress: 100, output: output || "GGUF model downloaded and verified." })
          showToast({ variant: "success", title: "GGUF model downloaded", description: "Model saved in %LOCALAPPDATA%\\WickedCode\\models." })
          await refreshGgufInventory()
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 1000))
      }
      throw new Error("Timed out waiting for the GGUF download. Its partial file can be resumed by starting the same download again.")
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setGgufDownload({ status: "error", output: message })
      showToast({ title: "GGUF download failed", description: message })
    }
  }

  const cancelGgufDownload = async () => {
    const job = ggufDownload()
    if (!job.id || job.status !== "running") return
    try {
      await server.api.shell.remove({ id: job.id, location: location() })
      setGgufDownload({ status: "cancelled", output: job.output + "\nDownload cancelled. The partial file is retained and can be resumed." })
      showToast({ title: "GGUF download cancelled", description: "The partial download was retained for resuming later." })
    } catch (error) {
      showToast({ title: "Could not cancel GGUF download", description: error instanceof Error ? error.message : String(error) })
    }
  }

  const refreshInventory = async () => {
    if (inventory() === "loading") return
    setInventory("loading")
    setInventoryOutput("Checking the Ollama runtime…")
    try {
      const created = await server.api.shell.create({
        command: "ollama list",
        cwd: props.directory,
        location: location(),
        timeout: 60_000,
        metadata: { purpose: "wicked-code-model-inventory" },
      })
      let cursor = 0
      let output = ""
      for (let attempt = 0; attempt < 60; attempt++) {
        const [state, page] = await Promise.all([
          server.api.shell.get({ id: created.data.id, location: location() }),
          server.api.shell.output({ id: created.data.id, location: location(), cursor, limit: 24_000 }),
        ])
        cursor = page.data.cursor
        output += page.data.output
        setInventoryOutput(output || "Waiting for Ollama…")
        if (state.data.status !== "running") {
          if (state.data.exit !== 0) throw new Error(output || "ollama list failed. Check that Ollama is installed and running.")
          const rows = output.split(/\r?\n/).slice(1).map((line) => line.trim().split(/\s{2,}/)[0]).filter(Boolean)
          setInstalled(rows)
          setInventory("ready")
          setInventoryOutput(rows.length ? `Found ${rows.length} installed model(s).` : "Ollama is available, but no models are installed yet.")
          return
        }
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
      throw new Error("Timed out while checking Ollama. Try again.")
    } catch (error) {
      setInventory("error")
      setInventoryOutput(error instanceof Error ? error.message : String(error))
      showToast({ title: "Could not read local models", description: error instanceof Error ? error.message : String(error) })
    }
  }

  const install = async (model: string) => {
    if (jobs()[model]?.status === "running" || jobs()[model]?.status === "starting") return
    update(model, { status: "starting", output: "Starting Ollama download…" })
    try {
      const created = await server.api.shell.create({
        command: `ollama pull ${model}`,
        cwd: props.directory,
        location: location(),
        timeout: 30 * 60 * 1000,
        metadata: { purpose: "wicked-code-model-install", model },
      })
      const id = created.data.id
      update(model, { id, status: "running", output: "Connected to Ollama. Waiting for download output…" })
      let cursor = 0
      while (true) {
        if (jobs()[model]?.status === "cancelled") break
        const [state, page] = await Promise.all([
          server.api.shell.get({ id, location: location() }),
          server.api.shell.output({ id, location: location(), cursor, limit: 24_000 }),
        ])
        if (jobs()[model]?.status === "cancelled") break
        cursor = page.data.cursor
        const output = page.data.output
        update(model, { id, status: state.data.status === "running" ? "running" : state.data.exit === 0 ? "done" : "error", output: (jobs()[model]?.output ?? "") + output || "Downloading model…" })
        if (state.data.status !== "running") {
          if (state.data.exit === 0) showToast({ variant: "success", title: "Model installed", description: `${model} is ready in Ollama.` })
          else showToast({ title: "Model installation failed", description: output || `ollama pull ${model} exited with code ${state.data.exit ?? "unknown"}.` })
          break
        }
        await new Promise((resolve) => setTimeout(resolve, 900))
      }
    } catch (error) {
      if (jobs()[model]?.status === "cancelled") return
      const message = error instanceof Error ? error.message : String(error)
      update(model, { status: "error", output: message })
      showToast({ title: "Could not install model", description: message })
    }
  }

  const cancel = async (model: string) => {
    const job = jobs()[model]
    if (!job?.id) return
    update(model, { ...job, status: "cancelled", output: job.output + "\nDownload cancelled." })
    try {
      await server.api.shell.remove({ id: job.id, location: location() })
    } catch (error) {
      update(model, { ...job, status: "running" })
      showToast({ title: "Could not cancel download", description: error instanceof Error ? error.message : String(error) })
    }
  }

  const copy = async (id: string) => {
    const command = `ollama pull ${id}`
    try {
      await navigator.clipboard.writeText(command)
      showToast({ variant: "success", title: "Ollama command copied", description: command })
    } catch {
      showToast({ title: "Could not copy command", description: "Copy this command manually: " + command })
    }
  }
  return (
    <div class="settings-section" data-component="local-model-catalog">
      <h3 class="settings-section-title">Wicked Code model library</h3>
      <p class="settings-provider-description">
        Install models directly from Wicked Code. Downloads run through the local server shell, show live Ollama output, and can be cancelled. Ollama must already be installed and running on the machine that hosts Wicked Code.
      </p>
      <div class="mt-4 rounded-md border border-border-base p-3 flex flex-col gap-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex flex-col gap-1">
            <h4 class="text-13-semibold text-v2-text-text-base">Standalone inference · Windows AMD + NVIDIA</h4>
            <p class="text-11-regular text-v2-text-text-muted">Automatically selects NVIDIA CUDA when driver-compatible, with Vulkan fallback; AMD Radeon uses Vulkan. Starter sizing targets 12 GB VRAM and 16 GB system RAM; no Ollama required.</p>
          </div>
          <Badge>Recommended</Badge>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Button size="normal" variant="primary" disabled={runtimeInstall().status === "starting" || runtimeInstall().status === "running"} onClick={() => void installStandaloneRuntime()}>
            <Icon name="download" />
            {runtimeInstall().status === "ready" ? "Reinstall runtime" : runtimeInstall().status === "running" || runtimeInstall().status === "starting" ? "Installing runtime…" : "Install standalone runtime"}
          </Button>
          <span class="text-11-regular text-v2-text-text-muted">Auto-selected llama.cpp · NVIDIA CUDA when driver-compatible, AMD Vulkan · no Ollama required</span>
        </div>
        <Show when={runtimeInstall().output}>
          <pre class="max-h-28 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border-base p-2 text-11-regular text-v2-text-text-muted">{runtimeInstall().output}</pre>
        </Show>
        <div class="grid grid-cols-2 gap-2">
          <div class="rounded-md bg-background-stronger p-2"><span class="text-11-regular text-v2-text-text-muted">Runtime</span><p class="text-12-semibold text-v2-text-text-base">{standaloneDefaults.backend}</p></div>
          <div class="rounded-md bg-background-stronger p-2"><span class="text-11-regular text-v2-text-text-muted">Model format</span><p class="text-12-semibold text-v2-text-text-base">{standaloneDefaults.format} · {standaloneDefaults.quantization}</p></div>
          <div class="rounded-md bg-background-stronger p-2"><span class="text-11-regular text-v2-text-text-muted">Initial context</span><p class="text-12-semibold text-v2-text-text-base">{standaloneDefaults.contextTokens.toLocaleString()} tokens</p></div>
          <div class="rounded-md bg-background-stronger p-2"><span class="text-11-regular text-v2-text-text-muted">Memory headroom</span><p class="text-12-semibold text-v2-text-text-base">{standaloneDefaults.reserveVramGB} GB VRAM · {standaloneDefaults.reserveSystemRamGB} GB RAM</p></div>
        </div>
        <div class="flex flex-col gap-2">
          <span class="text-11-semibold text-v2-text-text-base">Model picks for this hardware</span>
          <For each={standaloneModels}>
            {(model) => (
              <div class="flex items-start justify-between gap-3 rounded-md border border-border-base p-2">
                <div class="min-w-0 flex flex-col gap-1">
                  <div class="flex flex-wrap items-center gap-2"><span class="text-12-semibold text-v2-text-text-base">{model.name}</span><Badge>{model.family === "abliterated" ? "Abliterated fine-tune" : model.family === "dolphin" ? "Dolphin fine-tune" : model.family === "coding" ? "Coding model" : "General model"}</Badge><Badge>{model.fit === "best" ? "Good fit" : model.fit === "possible" ? "Tight fit" : "Avoid on this PC"}</Badge></div>
                  <span class="text-11-regular text-v2-text-text-muted">{model.size}</span>
                  <p class="text-11-regular text-v2-text-text-muted">{model.reason}</p>
                  <div class="flex flex-wrap items-center gap-2"><a class="text-11-regular text-v2-text-text-muted underline" href={model.url} target="_blank" rel="noreferrer">Hugging Face model files</a><Button size="normal" variant="ghost-muted" onClick={() => { setGgufRepo(model.id); setGgufFilename(""); }}>Use in GGUF downloader</Button></div>
                </div>
              </div>
            )}
          </For>
        </div>
        <div class="rounded-md border border-border-base p-3 flex flex-col gap-2">
          <div class="flex flex-col gap-1">
            <h4 class="text-13-semibold text-v2-text-text-base">Download GGUF directly from Hugging Face</h4>
            <p class="text-11-regular text-v2-text-text-muted">Public repositories work without an API key. Leave the filename blank to select Q4_K_M automatically (or the smallest available Q4 file). Gated repositories can use an HF_TOKEN environment variable on the machine running Wicked Code.</p>
          </div>
          <input
            class="w-full rounded-md border border-border-base bg-background-base px-3 py-2 text-13-regular text-v2-text-text-base"
            aria-label="Hugging Face repository"
            placeholder="owner/model-repository"
            value={ggufRepo()}
            onInput={(event) => setGgufRepo(event.currentTarget.value)}
          />
          <input
            class="w-full rounded-md border border-border-base bg-background-base px-3 py-2 text-13-regular text-v2-text-text-base"
            aria-label="GGUF filename"
            placeholder="Optional exact filename.gguf"
            value={ggufFilename()}
            onInput={(event) => setGgufFilename(event.currentTarget.value)}
          />
          <div class="flex items-center gap-2">
            <Button size="normal" variant="secondary" disabled={!ggufRepo().trim() || variantStatus() === "loading"} onClick={() => void findGgufVariants()}>
              <Icon name="list" />{variantStatus() === "loading" ? "Finding variants…" : "Find GGUF variants"}
            </Button>
            <Button size="normal" variant="primary" disabled={!ggufRepo().trim() || ggufDownload().status === "starting" || ggufDownload().status === "running"} onClick={() => void downloadGguf()}>
              <Icon name="download" />
              {ggufDownload().status === "starting" || ggufDownload().status === "running" ? "Downloading…" : "Download GGUF"}
            </Button>
            <span class="text-11-regular text-v2-text-text-muted">Saved under %LOCALAPPDATA%\\WickedCode\\models</span>
          </div>
          <Button size="normal" variant="ghost-muted" disabled={ggufInventory().status === "loading" || ggufDownload().status === "running" || ggufDownload().status === "starting"} onClick={() => void cleanupStaleGgufPartials()}>
            <Icon name="trash-2" />Clean stale partials (7+ days)
          </Button>
          <p class="text-11-regular text-v2-text-text-muted">Only abandoned partial downloads older than seven days are eligible. Installed models are never removed.</p>
          <Show when={variantStatus() === "ready" && ggufVariants().length > 0}>
            <div class="flex flex-col gap-2 rounded-md border border-border-base p-2">
              <span class="text-11-semibold text-v2-text-text-base">Available GGUF variants ({ggufVariants().length})</span>
              <Show when={ggufModelMetadata()}>
                {(metadata) => <div class="flex flex-wrap gap-2 text-11-regular text-v2-text-text-muted">
                  <Show when={metadata().architecture || metadata().modelType}><span>Architecture: {metadata().architecture || metadata().modelType}</span></Show>
                  <Show when={metadata().contextLength > 0}><span>Upstream context ceiling: {metadata().contextLength.toLocaleString()} tokens</span></Show>
                  <Show when={metadata().contextLength > 0}><span>Context metadata: {metadata().configMetadataSource}</span></Show>
                  <Show when={metadata().license}><span>License: {metadata().license}</span></Show>
                  <Show when={metadata().gated}><Badge>Gated repository · access may require HF_TOKEN</Badge></Show>
                  <Show when={metadata().pipelineTag && !/text-generation|conversational/i.test(metadata().pipelineTag)}><Badge>Check task compatibility: {metadata().pipelineTag}</Badge></Show>
                </div>}
              </Show>
              <select class="w-full rounded-md border border-border-base bg-background-base px-3 py-2 text-12-regular text-v2-text-text-base" aria-label="Choose GGUF quantization variant" value={ggufFilename()} onChange={(event) => setGgufFilename(event.currentTarget.value)}>
                <For each={ggufVariants()}>{(variant) => <option value={variant.filename}>{variant.recommended ? "Recommended · " : ""}{variant.quantization} · {variant.sizeBytes ? `${(variant.sizeBytes / 1024 / 1024 / 1024).toFixed(2)} GB` : "size unavailable"} · {variant.filename}</option>}</For>
              </select>
              <Show when={selectedVariantAssessment()}>{(assessment) => (
                <div class="flex flex-col gap-1 rounded-md bg-background-stronger p-2">
                  <div class="flex items-center gap-2">
                    <Badge>{assessment().status === "gpu-fit" ? "Likely GPU fit" : assessment().status === "cpu-offload" ? "CPU offload likely" : assessment().status === "not-recommended" ? "Too large for this profile" : "Memory unknown"}</Badge>
                    <span class="text-11-regular text-v2-text-text-muted">{assessment().estimatedRuntimeGB ? `~${assessment().estimatedRuntimeGB.toFixed(1)} GB estimated runtime memory` : "No file size metadata"}</span>
                  </div>
                  <p class="text-11-regular text-v2-text-text-muted">{assessment().description}</p>
                  <div class="flex flex-wrap gap-1">
                    <Badge>{assessment().recommendedBackend} preferred backend</Badge>
                    <Badge>{assessment().architectureSupport === "known" ? "Known architecture" : assessment().architectureSupport === "unverified" ? "Architecture needs verification" : "Architecture unavailable"}</Badge>
                    <Show when={assessment().quantization}><Badge>{assessment().quantization}</Badge></Show>
                    <Show when={assessment().estimatedKvCacheGB !== undefined}><Badge>KV cache ~{assessment().estimatedKvCacheGB!.toFixed(2)} GB</Badge></Show>
                  </div>
                  <Show when={assessment().warnings.length > 0}>
                    <ul class="list-disc pl-4 text-11-regular text-v2-text-text-muted">
                      <For each={assessment().warnings}>{(warning) => <li>{warning}</li>}</For>
                    </ul>
                  </Show>
                  <Show when={!ggufVariants().find((variant) => variant.filename === ggufFilename())?.quantizationKnown}><p class="text-11-regular text-v2-text-text-muted">Quantization could not be identified from this filename. Confirm the model card and quantization manually before downloading.</p></Show>
                  <Show when={assessment().status === "not-recommended"}><Badge color="warning">Not recommended for detected memory</Badge></Show>
                  <p class="text-11-regular text-v2-text-text-muted">Budget after desktop headroom: {assessment().availableVramGB.toFixed(1)} GB VRAM + {assessment().availableSystemRamGB.toFixed(1)} GB system RAM. Estimates are conservative guidance, not a load guarantee.</p>
                </div>
              )}</Show>
              <p class="text-11-regular text-v2-text-text-muted">Q4_K_M is preferred for this 12 GB VRAM / 16 GB RAM target when available. File size is a download estimate, not a guarantee of runtime memory use.</p>
            </div>
          </Show>
          <Show when={ggufDownload().status === "running" && ggufDownload().progress !== undefined}>
            <div class="flex flex-col gap-1">
              <div class="flex justify-between text-11-regular text-v2-text-text-muted"><span>Transfer progress</span><span>{ggufDownload().progress!.toFixed(1)}%</span></div>
              <div class="h-2 overflow-hidden rounded-full bg-background-stronger"><div class="h-full rounded-full bg-text-interactive-base transition-all" style={{ width: `${ggufDownload().progress}%` }} /></div>
            </div>
          </Show>
          <Show when={ggufDownload().status === "running"}>
            <Button size="normal" variant="ghost-muted" onClick={() => void cancelGgufDownload()}><Icon name="x" />Cancel download</Button>
          </Show>
          <Show when={ggufDownload().output}>
            <pre class="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border-base p-2 text-11-regular text-v2-text-text-muted">{ggufDownload().output}</pre>
          </Show>
        </div>
        <div class="rounded-md border border-border-base p-3 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex flex-col gap-1">
              <h4 class="text-13-semibold text-v2-text-text-base">Downloaded GGUF models</h4>
              <p class="text-11-regular text-v2-text-text-muted">Models stored locally by Wicked Code, separate from Ollama.</p>
            </div>
            <Button size="normal" variant="ghost-muted" disabled={ggufInventory().status === "loading"} onClick={() => void refreshGgufInventory()}>
              <Icon name="refresh-cw" />
              {ggufInventory().status === "loading" ? "Scanning…" : "Refresh"}
            </Button>
          </div>
          <Show when={ggufInventory().output}>
            <pre class="max-h-32 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border-base p-2 text-11-regular text-v2-text-text-muted">{ggufInventory().output}</pre>
          </Show>
          <Show when={ggufInventory().status === "ready" && ggufInventory().output.includes(".gguf")}>
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">Choose downloaded model
              <select class="w-full rounded-md border border-border-base bg-background-base px-3 py-2 text-13-regular text-v2-text-text-base" value={serverModelPath()} onChange={(event) => setServerModelPath(event.currentTarget.value)}>
                <For each={ggufInventory().output.split(/\r?\n/).filter((line) => !line.includes("|INVALID_HEADER|")).map((line) => line.split("|")[0]?.trim()).filter((path): path is string => !!path && path.toLowerCase().endsWith(".gguf"))}>{(path) => <option value={path}>{path}</option>}</For>
              </select>
            </label>
          </Show>
          <Button size="normal" variant="secondary" disabled={!serverModelPath().trim() || ggufInventory().status === "loading"} onClick={() => void repairSelectedGgufMetadata()}>
            <Icon name="file-check" />Validate / repair metadata
          </Button>
          <Button size="normal" variant="danger" disabled={!serverModelPath().trim() || ggufInventory().status === "loading" || llamaServer().status === "running" || llamaServer().status === "starting" || llamaServer().status === "stopping"} onClick={() => void removeSelectedGgufModel()}>
            <Icon name="trash-2" />Remove selected model
          </Button>
          <p class="text-11-regular text-v2-text-text-muted">Removal is limited to the selected GGUF and its matching metadata file inside Wicked Code model storage.</p>
        </div>
        <div class="rounded-md border border-border-base p-3 flex flex-col gap-2">
          <div class="flex flex-col gap-1">
            <h4 class="text-13-semibold text-v2-text-text-base">Local inference server</h4>
            <p class="text-11-regular text-v2-text-text-muted">Runs llama-server on 127.0.0.1 only. Choose a GGUF file from the inventory above and start the local API.</p>
          </div>
          <input class="w-full rounded-md border border-border-base bg-background-base px-3 py-2 text-13-regular text-v2-text-text-base" aria-label="GGUF model path" placeholder="%LOCALAPPDATA%\\WickedCode\\models\\repository\\model.gguf" value={serverModelPath()} onInput={(event) => setServerModelPath(event.currentTarget.value)} />
          <div class="flex flex-col gap-2">
            <span class="text-11-semibold text-v2-text-text-base">Saved configurations</span>
            <div class="flex flex-wrap gap-2">
              <input class="min-w-0 flex-1 rounded-md border border-border-base bg-background-base px-3 py-2 text-13-regular text-v2-text-text-base" aria-label="Profile name" placeholder="e.g. Qwen 7B daily" value={profileName()} onInput={(event) => setProfileName(event.currentTarget.value)} />
              <Button size="normal" variant="secondary" disabled={!profileName().trim()} onClick={() => {
                const next = { name: profileName().trim(), modelPath: serverModelPath(), port: serverPort(), context: serverContext(), gpuLayers: serverGpuLayers(), threads: serverThreads(), batchSize: serverBatchSize(), ubatchSize: serverUbatchSize(), backend: serverBackend(), tensorSplit: serverTensorSplit().trim() }
                setSavedProfiles((current) => upsertLocalInferenceProfile(current, next))
                setSelectedProfile(next.name)
                showToast({ variant: "success", title: "Inference profile saved", description: "This profile is stored in this browser on this device." })
              }}><Icon name="save" />Save profile</Button>
            </div>
            <Show when={savedProfiles().length > 0}>
              <div class="flex flex-wrap gap-2">
                <select class="min-w-0 flex-1 rounded-md border border-border-base bg-background-base px-3 py-2 text-13-regular text-v2-text-text-base" aria-label="Saved inference profiles" value={selectedProfile()} onChange={(event) => setSelectedProfile(event.currentTarget.value)}>
                  <option value="">Choose a saved profile</option>
                  <For each={savedProfiles()}>{(profile) => <option value={profile.name}>{profile.name}</option>}</For>
                </select>
                <Button size="normal" variant="secondary" disabled={!savedProfiles().some((item) => item.name === selectedProfile())} onClick={() => {
                  const profile = savedProfiles().find((item) => item.name === selectedProfile())
                  if (!profile) return
                  setServerModelPath(profile.modelPath)
                  setServerPort(profile.port)
                  setServerContext(profile.context)
                  setServerGpuLayers(profile.gpuLayers)
                  setServerThreads(profile.threads ?? "4")
                  setServerBatchSize(profile.batchSize ?? "256")
                  setServerUbatchSize(profile.ubatchSize ?? "128")
                  setServerBackend(profile.backend ?? "Auto")
                  setServerTensorSplit(profile.tensorSplit ?? "")
                  showToast({ variant: "success", title: "Inference profile loaded", description: profile.name })
                }}><Icon name="check" />Load</Button>
                <Button size="normal" variant="ghost-muted" disabled={!selectedProfile()} onClick={() => {
                  setSavedProfiles((current) => removeLocalInferenceProfile(current, selectedProfile()))
                  setSelectedProfile("")
                  showToast({ title: "Inference profile deleted" })
                }}><Icon name="trash-2" />Delete</Button>
              </div>
            </Show>
            <p class="text-11-regular text-v2-text-text-muted">Saved locally in this browser. Profiles are not synced to other devices or exported automatically.</p>
          </div>
          <div class="flex flex-col gap-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-11-semibold text-v2-text-text-base">Automatic memory optimization</span>
              <Button size="normal" variant="secondary" disabled={!serverModelPath().trim()} onClick={applyInferencePlan}><Icon name="gauge" />Optimize settings</Button>
            </div>
            <Show when={inferencePlan()}>{(plan) => (
              <div class="rounded-md border border-border-base p-2 flex flex-col gap-1">
                <div class="flex flex-wrap gap-2"><Badge>{plan().cpuOffload ? "CPU offload expected" : "GPU-first plan"}</Badge><Badge>{plan().contextTokens.toLocaleString()} context</Badge><Badge>{plan().threads} CPU threads</Badge></div>
                <p class="text-11-regular text-v2-text-text-muted">Estimated weights + KV cache: {plan().estimatedTotalGB.toFixed(1)} GB · GPU budget {plan().gpuBudgetGB.toFixed(1)} GB · system RAM budget {plan().systemBudgetGB.toFixed(1)} GB · target GPU layers {plan().gpuLayers}.</p>
                <Show when={plan().warnings.length > 0}><ul class="list-disc pl-4 text-11-regular text-v2-text-text-muted"><For each={plan().warnings}>{(warning) => <li>{warning}</li>}</For></ul></Show>
              </div>
            )}</Show>
            <span class="text-11-semibold text-v2-text-text-base">Performance presets</span>
            <div class="flex flex-wrap gap-2">
              <Button size="normal" variant="secondary" disabled={!serverModelPath().trim()} onClick={() => {
                const recommendation = recommendLocalServerSettings(serverModelPath(), standaloneProfile())
                setServerContext(String(recommendation.contextTokens))
                setServerGpuLayers(String(recommendation.gpuLayers))
                const size = recommendation.parameterBillions ? `${recommendation.parameterBillions}B model` : "Unrecognized model size"
                showToast({ title: "Model settings applied", description: `${size}: ${recommendation.description}` })
              }}>Auto-tune for selected model</Button>
            </div>
            <div class="flex flex-wrap gap-2">
              <For each={localInferencePresets}>
                {(preset) => (
                  <Button size="normal" variant="secondary" onClick={() => {
                    const resolved = resolveLocalInferencePreset(preset.id, standaloneProfile())
                    setServerContext(String(resolved.contextTokens))
                    setServerGpuLayers(String(resolved.gpuLayers))
                    showToast({ variant: "success", title: `${resolved.label} preset applied`, description: resolved.description })
                  }}>{preset.label}</Button>
                )}
              </For>
            </div>
            <p class="text-11-regular text-v2-text-text-muted">Auto-tune estimates model size from common GGUF filenames. GPU layer targets are starting points only; actual offload depends on architecture, quantization, driver, and free memory.</p>
          </div>
          <div class="grid grid-cols-2 md:grid-cols-3 gap-2">
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">Port<input class="w-full rounded-md border border-border-base bg-background-base px-2 py-2 text-13-regular text-v2-text-text-base" value={serverPort()} onInput={(event) => setServerPort(event.currentTarget.value)} /></label>
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">Context<input class="w-full rounded-md border border-border-base bg-background-base px-2 py-2 text-13-regular text-v2-text-text-base" value={serverContext()} onInput={(event) => setServerContext(event.currentTarget.value)} /></label>
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">GPU backend<select class="w-full rounded-md border border-border-base bg-background-base px-2 py-2 text-13-regular text-v2-text-text-base" value={serverBackend()} onChange={(event) => setServerBackend(event.currentTarget.value as "Auto" | "CUDA" | "Vulkan" | "CPU")}><option value="Auto">Automatic (installed runtime)</option><option value="CUDA">NVIDIA CUDA</option><option value="Vulkan">AMD / NVIDIA Vulkan</option><option value="CPU">CPU only</option></select></label>
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">GPU layers<input class="w-full rounded-md border border-border-base bg-background-base px-2 py-2 text-13-regular text-v2-text-text-base" value={serverGpuLayers()} onInput={(event) => setServerGpuLayers(event.currentTarget.value)} /></label>
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">Multi-GPU tensor split (optional)<input class="w-full rounded-md border border-border-base bg-background-base px-2 py-2 text-13-regular text-v2-text-text-base" placeholder="Blank = automatic · e.g. 1,1 or 2,1" value={serverTensorSplit()} onInput={(event) => setServerTensorSplit(event.currentTarget.value)} /><span class="text-10-regular text-v2-text-text-muted">Supply one positive ratio per GPU device in llama.cpp's listed order. Device memory is not pooled; incorrect ratios can cause allocation failures.</span></label>
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">CPU threads<input type="number" min="1" max="256" class="w-full rounded-md border border-border-base bg-background-base px-2 py-2 text-13-regular text-v2-text-text-base" value={serverThreads()} onInput={(event) => setServerThreads(event.currentTarget.value)} /></label>
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">Batch size<input type="number" min="1" max="2048" class="w-full rounded-md border border-border-base bg-background-base px-2 py-2 text-13-regular text-v2-text-text-base" value={serverBatchSize()} onInput={(event) => setServerBatchSize(event.currentTarget.value)} /></label>
            <label class="flex flex-col gap-1 text-11-regular text-v2-text-text-muted">Micro-batch<input type="number" min="1" max="2048" class="w-full rounded-md border border-border-base bg-background-base px-2 py-2 text-13-regular text-v2-text-text-base" value={serverUbatchSize()} onInput={(event) => setServerUbatchSize(event.currentTarget.value)} /></label>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button size="normal" variant="primary" disabled={llamaServer().status === "starting" || llamaServer().status === "stopping"} onClick={() => void manageLlamaServer("Start")}><Icon name="play" />Start server</Button>
            <Button size="normal" variant="secondary" disabled={llamaServer().status === "starting" || llamaServer().status === "stopping"} onClick={() => void manageLlamaServer("Stop")}><Icon name="square" />Stop server</Button>
            <Button size="normal" variant="ghost-muted" disabled={llamaServer().status === "starting" || llamaServer().status === "stopping"} onClick={() => void manageLlamaServer("Status")}><Icon name="refresh-cw" />Check status</Button>
            <Button size="normal" variant="ghost-muted" disabled={llamaServer().status !== "running"} onClick={() => void manageLlamaServer("Benchmark")}><Icon name="gauge" />Benchmark (3 prompts · 1 + 3 each)</Button>
            <Button size="normal" variant="ghost-muted" disabled={llamaServer().status === "starting" || llamaServer().status === "stopping"} onClick={() => void manageLlamaServer("Diagnostics")}><Icon name="activity" />Diagnostics</Button>
            <Show when={serverRecovery() && Object.keys(serverRecovery()!.retry).length > 0}>
              <Button size="normal" variant="secondary" onClick={applyServerRecovery}><Icon name="wrench" />Apply recovery settings</Button>
            </Show>
            <Button size="normal" variant="secondary" disabled={llamaServer().status !== "running"} onClick={() => void registerLocalProvider()}><Icon name="plug" />Register provider</Button>
          </div>
          <Show when={benchmarkResult()}>
            {(result) => <div class="rounded-md border border-border-base p-2 flex flex-col gap-1">
              <span class="text-11-semibold text-v2-text-text-base">Latest repeatable benchmark · {result().model}</span>
              <span class="text-11-regular text-v2-text-text-muted">Median request latency: {result().medianLatencyMs.toFixed(1)} ms · {result().sampleRuns} samples after {result().warmupRuns} warm-up</span>
              <span class="text-11-regular text-v2-text-text-muted">Generation: {result().medianGenerationTokensPerSecond != null ? `${result().medianGenerationTokensPerSecond.toFixed(2)} tokens/s` : "not reported"} · RAM after suite: {result().memoryAfterMB != null ? `${result().memoryAfterMB} MB` : "n/a"} · Peak: {result().peakWorkingSetMB != null ? `${result().peakWorkingSetMB} MB` : "n/a"}</span>
              <span class="text-10-regular text-v2-text-text-muted">{assessLocalBenchmarkMemoryPressure(result().peakWorkingSetMB ?? undefined, hardwareProfile().systemRamGB).message}{assessLocalBenchmarkMemoryPressure(result().peakWorkingSetMB ?? undefined, hardwareProfile().systemRamGB).processRamPercent !== undefined ? ` (${assessLocalBenchmarkMemoryPressure(result().peakWorkingSetMB ?? undefined, hardwareProfile().systemRamGB).processRamPercent}% of installed system RAM)` : ""}</span>
              <Show when={result().runtime}><span class="text-10-regular text-v2-text-text-muted">Runtime: {result().runtime?.productVersion ?? result().runtime?.fileVersion ?? "version unavailable"} · SHA-256 {result().runtime?.executableSha256?.slice(0, 16) ?? "unavailable"}</span></Show>
              <Show when={(result().gpuMemory ?? []).length > 0}><span class="text-10-semibold text-v2-text-text-base">Per-adapter dedicated GPU memory peak</span><For each={result().gpuMemory ?? []}>{(device) => <span class="text-10-regular text-v2-text-text-muted">{device.instance}: peak {device.dedicatedMB.toFixed(0)} MB{device.baselineMB != null ? ` · baseline ${device.baselineMB.toFixed(0)} MB` : ""}{device.increaseMB != null ? ` · increase +${device.increaseMB.toFixed(0)} MB` : ""}</span>}</For></Show><Show when={result().gpuMemorySource}><span class="text-10-regular text-v2-text-text-muted">GPU memory telemetry: {result().gpuMemorySource}</span></Show>
              <For each={result().promptSummaries ?? []}>{(sample) => <span class="text-10-regular text-v2-text-text-muted">{sample.prompt}: {sample.medianLatencyMs.toFixed(1)} ms median · {sample.medianGenerationTokensPerSecond != null ? `${sample.medianGenerationTokensPerSecond.toFixed(2)} tokens/s` : "rate n/a"}</span>}</For>
              <p class="text-10-regular text-v2-text-text-muted">{result().note}</p>
            </div>}
          </Show>
          <Show when={recommendLocalInferenceConfiguration(performanceSnapshots(), serverModelPath())}>
            {(recommendation) => <div class="rounded-md border border-border-base p-2 flex flex-col gap-1">
              <span class="text-11-semibold text-v2-text-text-base">Measured configuration suggestion · {recommendation().model}</span>
              <span class="text-11-regular text-v2-text-text-muted">Best median: {recommendation().best.configuration} · {recommendation().metric === "generation" ? recommendation().best.generationTokensPerSecond!.toFixed(1) : recommendation().best.promptTokensPerSecond!.toFixed(1)} tokens/s across {recommendation().bestRunCount} run(s)</span>
              <Show when={recommendation().bestMedianLatencyMs !== undefined}><span class="text-11-regular text-v2-text-text-muted">Median request latency: {recommendation().bestMedianLatencyMs!.toFixed(1)} ms</span></Show>
              <Show when={recommendation().bestPeakWorkingSetMB !== undefined}><span class="text-11-regular text-v2-text-text-muted">Highest sampled process working set across those runs: {recommendation().bestPeakWorkingSetMB!.toFixed(0)} MB{recommendation().bestPeakMemoryAboveBaselineMB !== undefined ? ` (+${recommendation().bestPeakMemoryAboveBaselineMB!.toFixed(0)} MB above baseline)` : ""}</span></Show>
              <span class="text-11-regular text-v2-text-text-muted">{recommendation().improvementPercent.toFixed(1)}% higher than the slowest recorded configuration across {recommendation().comparedConfigurations} settings combinations.</span>
              <p class="text-10-regular text-v2-text-text-muted">Benchmark configurations are ranked by median throughput across retained repeat runs; highest sampled process RAM is shown alongside speed. Diagnostics-only comparisons are used only when no benchmark exists. Benchmark and diagnostics observations are never mixed. Memory assessment compares process working set with installed system RAM. GPU memory peaks use Windows per-adapter dedicated-memory counters and reflect system-wide usage, not llama-server-only allocations. No settings are changed automatically.</p>
            </div>}
          </Show>
          <Show when={performanceSnapshots().length > 0}>
            <div class="rounded-md border border-border-base p-2 flex flex-col gap-1">
              <span class="text-11-semibold text-v2-text-text-base">Recent measured performance</span>
              <For each={performanceSnapshots()}>
                {(snapshot) => <div class="flex flex-wrap items-center justify-between gap-2 text-11-regular text-v2-text-text-muted">
                  <span class="min-w-0 truncate">{snapshot.model}<span class="block text-10-regular">{snapshot.configuration ?? "Legacy / settings not recorded"}</span></span>
                  <span>{snapshot.promptTokensPerSecond !== undefined ? `Prompt ${snapshot.promptTokensPerSecond.toFixed(1)} t/s` : "Prompt n/a"} · {snapshot.generationTokensPerSecond !== undefined ? `Generation ${snapshot.generationTokensPerSecond.toFixed(1)} t/s` : "Generation n/a"}</span>
                </div>}
              </For>
              <p class="text-10-regular text-v2-text-text-muted">Saved locally in this browser. Up to five benchmark runs per configuration and five configurations per model are retained; diagnostics retain the latest sample. Missing rates are n/a. Benchmarks are useful for same-machine comparisons, not standardized cross-device scores.</p>
            </div>
          </Show>
          <Show when={llamaServer().output}>
            <pre class="max-h-36 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border-base p-2 text-11-regular text-v2-text-text-muted">{llamaServer().output}</pre>
          </Show>
        </div>

        <div class="rounded-md border border-border-base p-3 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex flex-col gap-1">
              <h4 class="text-13-semibold text-v2-text-text-base">Detected hardware</h4>
              <p class="text-11-regular text-v2-text-text-muted">Scan this Windows PC to tune model recommendations for its actual GPU and memory.</p>
            </div>
            <Button size="normal" variant="secondary" disabled={hardwareScan().status === "scanning"} onClick={() => void detectLocalHardware()}>
              <Icon name="cpu" />{hardwareScan().status === "scanning" ? "Scanning…" : "Detect hardware"}
            </Button>
          </div>
          <div class="flex flex-wrap gap-2">
            <Badge>{hardwareProfile().gpuVendor.toUpperCase()}</Badge>
            <Badge>{hardwareProfile().systemRamGB} GB RAM</Badge>
            <Badge>{vramDetected() ? `${hardwareProfile().vramGB} GB VRAM` : `${hardwareProfile().vramGB} GB fallback VRAM`}</Badge>
          </div>
          <Show when={gpuDevices().length > 0}>
            <div class="flex flex-col gap-1 rounded-md bg-background-stronger p-2">
              <div class="text-11-medium text-v2-text-text-base">Detected GPU devices · {gpuDevices().length}</div>
              <For each={gpuDevices()}>{(device) => (
                <div class="flex flex-col gap-0.5 text-11-regular text-v2-text-text-muted">
                  <span>GPU {device.index}: {device.name}{device.driverVersion ? ` · driver ${device.driverVersion}` : ""}</span>
                  <span>{device.totalVramGB === undefined ? "Dedicated VRAM unavailable" : `${device.totalVramGB.toFixed(2)} GB total`}{device.freeVramGB === undefined ? "" : ` · ${device.freeVramGB.toFixed(2)} GB free`} · {device.memorySource}</span>
                </div>
              )}</For>
              <p class="text-10-regular text-v2-text-text-muted">Per-device memory is shown separately. Multiple GPUs do not automatically form one shared VRAM pool; actual multi-GPU offload depends on the installed llama.cpp backend and its device-split support.</p>
            </div>
          </Show>
          <Show when={gpuDevices().length === 0 && hardwareAdapters().length > 0}>
            <ul class="list-disc pl-4 text-11-regular text-v2-text-text-muted"><For each={hardwareAdapters()}>{(adapter) => <li>{adapter.name}{adapter.driverVersion ? ` · driver ${adapter.driverVersion}` : ""}</li>}</For></ul>
          </Show>
          <p class="text-11-regular text-v2-text-text-muted">{hardwareScan().output || `VRAM source: ${vramSource()}. Some AMD and integrated GPU drivers do not expose reliable dedicated VRAM through Windows WMI; in that case the conservative fallback remains in use.`}</p>
          <div class="flex flex-wrap gap-2"><Badge>{availableRamGB() === undefined ? "Free RAM unavailable" : `${availableRamGB()} GB free RAM`}</Badge><Badge>{freeVramGB() === undefined ? "Free VRAM unavailable" : `${freeVramGB()} GB free VRAM`}</Badge></div>
        </div>
        <ul class="list-disc pl-4 text-11-regular text-v2-text-text-muted"><For each={standaloneDefaults.notes}>{(note) => <li>{note}</li>}</For></ul>
        <p class="text-11-regular text-v2-text-text-muted">These are conservative estimates based on the detected hardware when available. Exact free VRAM, quantization, context, and driver behavior still determine what fits. The GGUF downloader fetches public model files directly, and the local inference server can now be started and stopped from this panel. Register provider adds a local OpenAI-compatible model entry to Wicked Code's global configuration. Abliterated and Dolphin fine-tunes are generally less refusal-prone, but can still refuse some requests. Model licenses and redistribution terms vary; check each model card.</p>
      </div>
      <div class="mt-4 rounded-md border border-border-base p-3 flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex flex-col gap-1">
            <h4 class="text-13-semibold text-v2-text-text-base">Installed local models</h4>
            <p class="text-11-regular text-v2-text-text-muted">Read the model inventory from the Ollama runtime on this server.</p>
          </div>
          <Button size="normal" variant="ghost-muted" disabled={inventory() === "loading"} onClick={() => void refreshInventory()}>
            <Icon name="refresh-cw" />
            {inventory() === "loading" ? "Checking…" : "Refresh"}
          </Button>
        </div>
        <Show when={inventory() === "ready" && installed().length > 0}>
          <div class="flex flex-wrap gap-1">
            <For each={installed()}>{(model) => <Badge>{model}</Badge>}</For>
          </div>
        </Show>
        <Show when={inventoryOutput()}>
          <p class="text-11-regular text-v2-text-text-muted">{inventoryOutput()}</p>
        </Show>
      </div>
      <div class="mt-4 rounded-md border border-border-base p-3 flex flex-col gap-2">
        <div class="flex flex-col gap-1">
          <h4 class="text-13-semibold text-v2-text-text-base">Install any Ollama model</h4>
          <p class="text-11-regular text-v2-text-text-muted">
            Enter a model tag from the Ollama library to install models that are not listed below. No cloud API key is required.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <input
            class="min-w-0 flex-1 rounded-md border border-border-base bg-background-base px-3 py-2 text-13-regular text-v2-text-text-base"
            aria-label="Ollama model tag"
            placeholder="e.g. qwen3-coder:latest"
            value={customModel()}
            onInput={(event) => setCustomModel(event.currentTarget.value)}
          />
          <Button
            size="normal"
            variant="primary"
            disabled={!customModel().trim() || jobs()[customModel().trim()]?.status === "running" || jobs()[customModel().trim()]?.status === "starting"}
            onClick={() => {
              const model = customModel().trim()
              if (!/^[a-zA-Z0-9][a-zA-Z0-9._:/-]*$/.test(model)) {
                showToast({ title: "Invalid model tag", description: "Use only letters, numbers, dots, underscores, colons, slashes, and hyphens." })
                return
              }
              void install(model)
            }}
          >
            <Icon name="download" />
            Install model
          </Button>
        </div>
        <Show when={jobs()[customModel().trim()]}>
          {(job) => (
            <div class="rounded-md border border-border-base p-2">
              <div class="text-11-semibold text-v2-text-text-base">
                {job().status === "done" ? "Installed" : job().status === "error" ? "Installation failed" : job().status === "cancelled" ? "Cancelled" : "Downloading"}
              </div>
              <pre class="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-words text-11-regular text-v2-text-text-muted">{job().output}</pre>
              <Show when={job().status === "running" || job().status === "starting"}>
                <Button size="normal" variant="ghost-muted" onClick={() => void cancel(customModel().trim())}>
                  <Icon name="x" />
                  Cancel download
                </Button>
              </Show>
            </div>
          )}
        </Show>
      </div>
      <For each={groups}>
        {(group) => (
          <div class="mt-4 flex flex-col gap-2">
            <div class="flex flex-col gap-1">
              <h4 class="text-13-semibold text-v2-text-text-base">{group.title}</h4>
              <p class="text-11-regular text-v2-text-text-muted">{group.description}</p>
            </div>
            <div class="flex flex-col gap-2">
              <For each={group.models}>
                {(model) => (
                  <div class="settings-provider-row">
                    <div class="settings-provider-copy min-w-0">
                      <div class="settings-provider-main">
                        <span class="settings-provider-name">{model.name}</span>
                        <Badge>{model.id}</Badge>
                      </div>
                      <p class="settings-provider-description">{model.note}</p>
                      <a class="text-11-regular text-v2-text-text-muted underline" href={model.url} target="_blank" rel="noreferrer">
                        Model details
                      </a>
                    </div>
                    <div class="flex flex-col items-end gap-1">
                      <Show
                        when={jobs()[model.id]?.status === "running" || jobs()[model.id]?.status === "starting"}
                        fallback={
                          <Button size="normal" variant="ghost-muted" onClick={() => void install(model.id)}>
                            <Icon name="download" />
                            {jobs()[model.id]?.status === "done" ? "Install again" : "Install locally"}
                          </Button>
                        }
                      >
                        <Button size="normal" variant="ghost-muted" onClick={() => void cancel(model.id)}>
                          <Icon name="x" />
                          Cancel download
                        </Button>
                      </Show>
                      <Button size="normal" variant="ghost-muted" onClick={() => void copy(model.id)}>
                        <Icon name="copy" />
                        Copy pull command
                      </Button>
                    </div>
                    <Show when={jobs()[model.id]}>
                      {(job) => (
                        <div class="w-full mt-2 rounded-md border border-border-base p-2">
                          <div class="flex items-center justify-between gap-2">
                            <span class="text-11-semibold text-v2-text-text-base">{job().status === "done" ? "Installed" : job().status === "error" ? "Installation failed" : job().status === "cancelled" ? "Cancelled" : "Downloading"}</span>
                            <Show when={job().status === "running" || job().status === "starting"}>
                              <span class="text-11-regular text-v2-text-text-muted">Live output</span>
                            </Show>
                          </div>
                          <pre class="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-words text-11-regular text-v2-text-text-muted">{job().output}</pre>
                        </div>
                      )}
                    </Show>
                  </div>
                )}
              </For>
            </div>
          </div>
        )}
      </For>
      <p class="mt-3 text-11-regular text-v2-text-text-muted">
        Model sizes and hardware requirements vary. Check the linked model page and license before downloading. Local models do not need a cloud API key, but they do need Ollama installed and enough RAM/VRAM. Community fine-tunes are third-party releases, not guarantees of unrestricted output, tool support, or quality.
      </p>
    </div>
  )
}
