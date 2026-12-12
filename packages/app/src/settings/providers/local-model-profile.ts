export type LocalModelProfile = {
  platform: "windows" | "linux" | "macos" | "unknown"
  gpuVendor: "amd" | "nvidia" | "intel" | "apple" | "unknown"
  vramGB: number
  systemRamGB: number
}


export type LocalGpuDeviceReport = {
  index: number
  name: string
  uuid?: string
  totalVramGB?: number
  freeVramGB?: number
  driverVersion: string
  memorySource: string
}

export type LocalHardwareReport = {
  profile: LocalModelProfile
  gpuAdapters: { name: string; driverVersion: string }[]
  gpuDevices: LocalGpuDeviceReport[]
  gpuDeviceCount: number
  vramSource: string
  vramDetected: boolean
  freeVramGB?: number
  freeVramSource: string
  availableRamGB?: number
}

export function parseLocalHardwareReport(
  output: string,
  fallback: LocalModelProfile = { platform: "windows", gpuVendor: "unknown", vramGB: 0, systemRamGB: 0 },
): LocalHardwareReport | undefined {
  const line = output.split(/\\r?\\n/).find((item) => item.startsWith("HARDWARE_JSON:"))
  if (!line) return undefined
  try {
    const value = JSON.parse(line.slice("HARDWARE_JSON:".length)) as {
      platform?: string
      gpuVendor?: string
      vramGB?: number | null
      vramSource?: string
      systemRamGB?: number
      gpuAdapters?: { name?: string; driverVersion?: string }[]
      gpuDevices?: { index?: number; name?: string; uuid?: string | null; totalVramGB?: number | null; freeVramGB?: number | null; driverVersion?: string; memorySource?: string }[]
      gpuDeviceCount?: number
      freeVramGB?: number | null
      freeVramSource?: string
      availableRamGB?: number | null
    }
    const platform = value.platform === "windows" || value.platform === "linux" || value.platform === "macos" ? value.platform : fallback.platform
    const gpuVendor = value.gpuVendor === "amd" || value.gpuVendor === "nvidia" || value.gpuVendor === "intel" || value.gpuVendor === "apple" ? value.gpuVendor : "unknown"
    const vramDetected = typeof value.vramGB === "number" && Number.isFinite(value.vramGB) && value.vramGB > 0
    return {
      profile: {
        platform,
        gpuVendor,
        vramGB: vramDetected ? value.vramGB! : fallback.vramGB,
        systemRamGB: typeof value.systemRamGB === "number" && Number.isFinite(value.systemRamGB) && value.systemRamGB > 0 ? value.systemRamGB : fallback.systemRamGB,
      },
      gpuAdapters: Array.isArray(value.gpuAdapters) ? value.gpuAdapters.map((adapter) => ({
        name: typeof adapter.name === "string" ? adapter.name : "Unknown adapter",
        driverVersion: typeof adapter.driverVersion === "string" ? adapter.driverVersion : "",
      })) : [],
      gpuDevices: Array.isArray(value.gpuDevices) ? value.gpuDevices.map((device, index) => ({
        index: typeof device.index === "number" && Number.isFinite(device.index) ? device.index : index,
        name: typeof device.name === "string" ? device.name : "Unknown GPU",
        uuid: typeof device.uuid === "string" ? device.uuid : undefined,
        totalVramGB: typeof device.totalVramGB === "number" && Number.isFinite(device.totalVramGB) && device.totalVramGB > 0 ? device.totalVramGB : undefined,
        freeVramGB: typeof device.freeVramGB === "number" && Number.isFinite(device.freeVramGB) && device.freeVramGB >= 0 ? device.freeVramGB : undefined,
        driverVersion: typeof device.driverVersion === "string" ? device.driverVersion : "",
        memorySource: typeof device.memorySource === "string" ? device.memorySource : "unavailable",
      })) : [],
      gpuDeviceCount: typeof value.gpuDeviceCount === "number" && Number.isFinite(value.gpuDeviceCount) && value.gpuDeviceCount >= 0 ? value.gpuDeviceCount : (Array.isArray(value.gpuDevices) ? value.gpuDevices.length : 0),
      vramSource: typeof value.vramSource === "string" ? value.vramSource : "unavailable",
      vramDetected,
      freeVramGB: typeof value.freeVramGB === "number" && Number.isFinite(value.freeVramGB) && value.freeVramGB >= 0 ? value.freeVramGB : undefined,
      freeVramSource: typeof value.freeVramSource === "string" ? value.freeVramSource : "unavailable",
      availableRamGB: typeof value.availableRamGB === "number" && Number.isFinite(value.availableRamGB) && value.availableRamGB >= 0 ? value.availableRamGB : undefined,
    }
  } catch {
    return undefined
  }
}

export type LocalModelRecommendation = {
  id: string
  name: string
  size: string
  fit: "best" | "possible" | "avoid"
  family: "abliterated" | "dolphin" | "coding" | "general"
  reason: string
  url: string
}

const recommendations: LocalModelRecommendation[] = [
  {
    id: "QuantFactory/Dolphin3.0-Qwen2.5-3b-GGUF",
    name: "Dolphin 3.0 Qwen 2.5 3B",
    size: "GGUF · Q4 quantization · compact",
    fit: "best",
    family: "dolphin",
    reason: "Compact general, coding, and tool-use fine-tune known for a more permissive response style.",
    url: "https://huggingface.co/QuantFactory/Dolphin3.0-Qwen2.5-3b-GGUF",
  },
  {
    id: "bartowski/Dolphin3.0-Llama3.1-8B-GGUF",
    name: "Dolphin 3.0 Llama 3.1 8B",
    size: "GGUF · Q4_K_M · roughly 4.9 GB",
    fit: "possible",
    family: "dolphin",
    reason: "More capable general-purpose permissive fine-tune; check the inherited Llama 3.1 license before redistribution.",
    url: "https://huggingface.co/bartowski/Dolphin3.0-Llama3.1-8B-GGUF",
  },
  {
    id: "mradermacher/Huihui-Qwen3.5-2B-abliterated-GGUF",
    name: "Huihui Qwen 3.5 2B Abliterated",
    size: "GGUF · Q4 quantization · small download",
    fit: "best",
    family: "abliterated",
    reason: "Very light local assistant; reduced-refusal community fine-tune, but less capable than larger coding models.",
    url: "https://huggingface.co/mradermacher/Huihui-Qwen3.5-2B-abliterated-GGUF",
  },
  {
    id: "mradermacher/Huihui-Qwen3.5-4B-abliterated-GGUF",
    name: "Huihui Qwen 3.5 4B Abliterated",
    size: "GGUF · Q4 quantization · roughly 3 GB class",
    fit: "best",
    family: "abliterated",
    reason: "Best starting point for a smaller, less refusal-prone general assistant on this memory budget.",
    url: "https://huggingface.co/mradermacher/Huihui-Qwen3.5-4B-abliterated-GGUF",
  },
  {
    id: "Qwen/Qwen2.5-Coder-7B-Instruct-GGUF",
    name: "Qwen 2.5 Coder 7B",
    size: "GGUF · Q4 quantization · roughly 5 GB class",
    fit: "best",
    family: "coding",
    reason: "A practical coding-focused model size for 12 GB VRAM; start with 4K context and leave display-driver headroom.",
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF",
  },
  {
    id: "bartowski/Qwen2.5-Coder-3B-Instruct-GGUF",
    name: "Qwen 2.5 Coder 3B",
    size: "GGUF · Q4_K_M · compact coding model",
    fit: "best",
    family: "coding",
    reason: "Lower-memory coding option for faster iteration, completion, and debugging.",
    url: "https://huggingface.co/bartowski/Qwen2.5-Coder-3B-Instruct-GGUF",
  },
  {
    id: "bartowski/StarCoder2-3B-GGUF",
    name: "StarCoder2 3B",
    size: "GGUF · Q4 quantization · compact",
    fit: "best",
    family: "coding",
    reason: "Small multilingual code model for autocomplete and lightweight code generation.",
    url: "https://huggingface.co/bartowski/StarCoder2-3B-GGUF",
  },
  {
    id: "bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF",
    name: "DeepSeek R1 Distill Qwen 7B",
    size: "GGUF · Q4_K_M · roughly 5 GB class",
    fit: "possible",
    family: "general",
    reason: "Reasoning-oriented local option; slower than a code-specialized model but useful for planning and debugging.",
    url: "https://huggingface.co/bartowski/DeepSeek-R1-Distill-Qwen-7B-GGUF",
  },
  {
    id: "mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF",
    name: "Huihui Qwen 3.5 9B Abliterated",
    size: "GGUF · Q4 quantization · roughly 6–7 GB class",
    fit: "possible",
    family: "abliterated",
    reason: "More capable, less refusal-prone option. Use a short context and partial CPU offload if GPU memory is tight.",
    url: "https://huggingface.co/mradermacher/Huihui-Qwen3.5-9B-abliterated-GGUF",
  },
  {
    id: "huihui-ai/Huihui-Qwen3.5-27B-abliterated",
    name: "Huihui Qwen 3.5 27B Abliterated",
    size: "27B · quantized GGUF required · large download",
    fit: "avoid",
    family: "abliterated",
    reason: "Catalogued for larger workstations; not a sensible fit for 16 GB system RAM and 12 GB VRAM.",
    url: "https://huggingface.co/huihui-ai/Huihui-Qwen3.5-27B-abliterated",
  },
  {
    id: "mradermacher/Huihui-Qwen3.5-35B-A3B-abliterated-GGUF",
    name: "Huihui Qwen 3.5 35B A3B Abliterated",
    size: "35B MoE · quantized GGUF required · large download",
    fit: "avoid",
    family: "abliterated",
    reason: "MoE active-parameter count does not remove the need to store model weights; use on a higher-memory machine.",
    url: "https://huggingface.co/mradermacher/Huihui-Qwen3.5-35B-A3B-abliterated-GGUF",
  },
  {
    id: "huihui-ai/Huihui-Qwen3.5-122B-A10B-abliterated-GGUF",
    name: "Huihui Qwen 3.5 122B A10B Abliterated",
    size: "122B MoE · very large GGUF",
    fit: "avoid",
    family: "abliterated",
    reason: "Included for discovery only; far beyond this machine's practical memory capacity.",
    url: "https://huggingface.co/huihui-ai/Huihui-Qwen3.5-122B-A10B-abliterated-GGUF",
  },
  {
    id: "Qwen/Qwen2.5-Coder-14B-Instruct-GGUF",
    name: "Qwen 2.5 Coder 14B",
    size: "GGUF · Q4 quantization · roughly 9–10 GB class",
    fit: "avoid",
    family: "coding",
    reason: "Not a good default for 12 GB VRAM plus 16 GB system RAM after context cache and Windows overhead.",
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-14B-Instruct-GGUF",
  },
]

export function recommendLocalModels(profile: LocalModelProfile): LocalModelRecommendation[] {
  return recommendations.map((item) => {
    const tightMemory = profile.systemRamGB <= 16 || profile.vramGB <= 12
    if (!tightMemory) return item
    if (item.fit === "best") return item
    if (item.fit === "possible" && profile.vramGB >= 10 && profile.systemRamGB >= 16) return item
    return { ...item, fit: "avoid" }
  })
}

export function localInferenceDefaults(profile: LocalModelProfile) {
  const lowMemory = profile.systemRamGB <= 16
  return {
    backend:
      profile.platform === "windows" && profile.gpuVendor === "nvidia"
        ? "llama.cpp CUDA (driver-compatible) / Vulkan fallback"
        : profile.platform === "windows" && profile.gpuVendor === "amd"
          ? "llama.cpp Vulkan"
          : "llama.cpp",
    format: "GGUF",
    quantization: "Q4_K_M",
    contextTokens: lowMemory ? 4096 : 8192,
    gpuLayers: "auto",
    reserveVramGB: profile.vramGB <= 12 ? 2 : 1.5,
    reserveSystemRamGB: lowMemory ? 4 : 6,
    notes: [
      "Use a Q4_K_M quantization first; only move to Q5 after confirming memory headroom.",
      "Keep context at 4K initially. KV cache grows with context length and can trigger out-of-memory errors.",
      "Let llama.cpp auto-select GPU layers, then reduce GPU layers if Windows reports allocation failures.",
      "Keep at least 2 GB of VRAM free for the display driver and desktop.",
      "Use Vulkan as the cross-vendor fallback on Windows; AMD Radeon uses Vulkan, while NVIDIA can use CUDA when its driver and matching runtime package are compatible.",
      "On Windows, prefer NVIDIA CUDA 13.5 with Windows driver 580.65.06+ or CUDA 12.4 with Windows driver 551.61+; fall back to Vulkan if a matching official runtime is unavailable.",
      "Abliterated and Dolphin-style fine-tunes can reduce conversational refusals, but no model is guaranteed to have zero refusals.",
      "Model behavior preferences do not disable Wicked Code's workspace permissions, shell approvals, or process isolation.",
    ],
  } as const
}


export type LocalInferencePreset = {
  id: "safe" | "balanced" | "quality"
  label: string
  contextTokens: number
  gpuLayers: number
  description: string
}

/** Conservative presets for Windows desktops with 12 GB VRAM and 16 GB RAM. */
export const localInferencePresets: readonly LocalInferencePreset[] = [
  { id: "safe", label: "Low memory", contextTokens: 2048, gpuLayers: 24, description: "Prioritizes stability and leaves more memory for Windows." },
  { id: "balanced", label: "Balanced", contextTokens: 4096, gpuLayers: 99, description: "Recommended starting point; llama.cpp offloads as many layers as fit." },
  { id: "quality", label: "Long context", contextTokens: 8192, gpuLayers: 99, description: "More context, higher memory use; best for smaller quantized models." },
] as const

export function resolveLocalInferencePreset(id: LocalInferencePreset["id"], profile: LocalModelProfile) {
  const preset = localInferencePresets.find((item) => item.id === id)!
  const constrained = profile.systemRamGB <= 16 || profile.vramGB <= 12
  if (constrained && id === "quality") {
    return { ...preset, contextTokens: 4096, description: "Capped at 4K for this memory profile to reduce out-of-memory risk." }
  }
  return preset
}


export type LocalModelVariantAssessment = {
  status: "gpu-fit" | "cpu-offload" | "not-recommended" | "unknown"
  estimatedRuntimeGB?: number
  estimatedKvCacheGB?: number
  availableVramGB: number
  availableSystemRamGB: number
  recommendedBackend: "CUDA" | "Vulkan" | "Metal" | "CPU"
  architectureSupport: "known" | "unverified" | "missing"
  quantization?: string
  warnings: string[]
  description: string
}

const knownLlamaCppArchitectures = new Set([
  "llama", "qwen", "qwen2", "qwen2moe", "qwen3", "qwen3moe", "mistral", "mixtral",
  "gemma", "gemma2", "gemma3", "phi2", "phi3", "phi4", "deepseek", "deepseek2",
  "command-r", "command-r-plus", "granite", "starcoder2", "internlm2", "minicpm",
  "rwkv6", "falcon", "bloom", "stablelm", "olmo", "jamba", "exaone", "nemotron",
])

export function classifyLocalQuantization(filename: string): string | undefined {
  const match = filename.match(/(?:^|[._-])((?:IQ[0-9]+(?:_[A-Z0-9]+)*|Q[0-9]+_[KMS]_[A-Z0-9]+|Q[0-9]+_[0-9]+|Q[0-9]+)(?=$|[._-])/i)
  return match?.[1]?.toUpperCase()
}

/**
 * Heuristic only: file size plus GGUF metadata are used to estimate weight and
 * KV-cache pressure. llama.cpp startup diagnostics remain authoritative.
 */
export function assessLocalModelVariant(
  sizeBytes: number,
  profile: LocalModelProfile,
  options: { filename?: string; metadata?: LocalGgufMetadata; contextTokens?: number } = {},
): LocalModelVariantAssessment {
  const availableVramGB = Math.max(0, profile.vramGB - Math.min(2, profile.vramGB * 0.2))
  const availableSystemRamGB = Math.max(0, profile.systemRamGB - Math.min(4, profile.systemRamGB * 0.25))
  const recommendedBackend = profile.gpuVendor === "nvidia" ? "CUDA" : profile.gpuVendor === "amd" || profile.gpuVendor === "intel" ? "Vulkan" : profile.gpuVendor === "apple" ? "Metal" : "CPU"
  const architecture = options.metadata?.architecture?.toLowerCase()
  const architectureSupport = !architecture ? "missing" : knownLlamaCppArchitectures.has(architecture) ? "known" : "unverified"
  const quantization = options.filename ? classifyLocalQuantization(options.filename) : undefined
  const warnings: string[] = []
  if (!architecture) warnings.push("GGUF architecture metadata is unavailable; runtime compatibility cannot be checked in advance.")
  else if (architectureSupport === "unverified") warnings.push(`Architecture '${architecture}' is not in Wicked Code's known compatibility list; verify support in the installed llama.cpp build.`)
  if (profile.gpuVendor === "nvidia") warnings.push("CUDA is preferred when the installed llama.cpp build and NVIDIA driver match; Vulkan is the fallback.")
  if (profile.gpuVendor === "amd") warnings.push("Vulkan is the Windows AMD path in this installer; verify that the installed driver exposes the GPU to llama.cpp.")
  if (profile.gpuVendor === "intel") warnings.push("Vulkan support depends on the Intel driver and the installed llama.cpp build.")
  if (profile.gpuVendor === "unknown") warnings.push("GPU vendor is unknown; CPU is the conservative backend until hardware detection is refreshed.")
  if (quantization?.startsWith("IQ")) warnings.push("Importance-matrix quantization support and performance can vary by llama.cpp build; verify the selected tensor types.")
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { status: "unknown", availableVramGB, availableSystemRamGB, recommendedBackend, architectureSupport, quantization, estimatedKvCacheGB: 0, warnings, description: "File size is unavailable; check the model card and monitor memory while loading." }
  }
  const fileGB = sizeBytes / (1024 ** 3)
  const estimatedRuntimeGB = Math.ceil((fileGB * 1.15 + 0.75) * 10) / 10
  const context = Math.max(0, options.contextTokens ?? 4096)
  const estimatedKvCacheGB = estimateLocalKvCacheGB(context, options.metadata)
  const totalRuntimeGB = Math.ceil((estimatedRuntimeGB + estimatedKvCacheGB) * 10) / 10
  if (totalRuntimeGB <= availableVramGB) {
    return { status: "gpu-fit", estimatedRuntimeGB: totalRuntimeGB, estimatedKvCacheGB, availableVramGB, availableSystemRamGB, recommendedBackend, architectureSupport, quantization, warnings, description: `Estimated ${totalRuntimeGB.toFixed(1)} GB including a ${context.toLocaleString()}-token KV cache; likely GPU fit within ${availableVramGB.toFixed(1)} GB headroom.` }
  }
  if (totalRuntimeGB <= availableVramGB + availableSystemRamGB) {
    warnings.push("Partial CPU offload may be required; generation speed can drop substantially.")
    return { status: "cpu-offload", estimatedRuntimeGB: totalRuntimeGB, estimatedKvCacheGB, availableVramGB, availableSystemRamGB, recommendedBackend, architectureSupport, quantization, warnings, description: `Estimated ${totalRuntimeGB.toFixed(1)} GB exceeds the GPU budget; partial CPU/RAM offload may work.` }
  }
  warnings.push("Choose a smaller model or quantization; estimated working memory exceeds combined GPU and system-RAM headroom.")
  return { status: "not-recommended", estimatedRuntimeGB: totalRuntimeGB, estimatedKvCacheGB, availableVramGB, availableSystemRamGB, recommendedBackend, architectureSupport, quantization, warnings, description: `Estimated ${totalRuntimeGB.toFixed(1)} GB exceeds the combined ${(availableVramGB + availableSystemRamGB).toFixed(1)} GB working budget.` }
}


export type LocalInferencePlan = {
  contextTokens: number
  gpuLayers: number
  threads: number
  batchSize: number
  ubatchSize: number
  estimatedModelGB: number
  estimatedKvCacheGB: number
  estimatedTotalGB: number
  gpuBudgetGB: number
  systemBudgetGB: number
  cpuOffload: boolean
  warnings: string[]
}

export type LocalGgufMetadata = {
  architecture?: string
  contextLength?: number
  blockCount?: number
  embeddingLength?: number
  attentionHeadCount?: number
  attentionKvHeadCount?: number
}

/** Estimates F16 KV-cache bytes/token from GGUF architecture metadata. */
export function estimateLocalKvCacheGB(contextTokens: number, metadata?: LocalGgufMetadata): number {
  const layers = metadata?.blockCount
  const embedding = metadata?.embeddingLength
  const heads = metadata?.attentionHeadCount
  const kvHeads = metadata?.attentionKvHeadCount ?? heads
  const valid = [layers, embedding, heads, kvHeads].every((value) => typeof value === "number" && Number.isFinite(value) && value > 0)
  const bytesPerToken = valid
    ? 4 * layers! * kvHeads! * (embedding! / heads!)
    : 0.00005 * 1024 ** 3
  return Math.ceil((Math.max(0, contextTokens) * bytesPerToken / (1024 ** 3)) * 100) / 100
}

/**
 * Produces a conservative first-load plan from measured free memory and the
 * selected GGUF size. This is a heuristic; llama.cpp logs remain authoritative.
 */
export function planLocalInference(input: {
  modelBytes: number
  profile: LocalModelProfile
  freeVramGB?: number
  availableRamGB?: number
  requestedContext?: number
  logicalCores?: number
  ggufMetadata?: LocalGgufMetadata
}): LocalInferencePlan {
  const profile = input.profile
  const totalVram = Math.max(0, input.freeVramGB ?? profile.vramGB - 2)
  const totalRam = Math.max(0, input.availableRamGB ?? profile.systemRamGB - 4)
  const modelGB = Number.isFinite(input.modelBytes) && input.modelBytes > 0 ? input.modelBytes / (1024 ** 3) * 1.08 : 0
  const gpuBudgetGB = Math.max(0, Math.min(totalVram, profile.vramGB - Math.min(2, profile.vramGB * 0.2)))
  const systemBudgetGB = Math.max(0, Math.min(totalRam, profile.systemRamGB - Math.min(4, profile.systemRamGB * 0.25)))
  const upstreamContext = input.ggufMetadata?.contextLength
  const requested = Math.max(512, Math.min(input.requestedContext ?? (profile.systemRamGB <= 16 ? 4096 : 8192),
    typeof upstreamContext === "number" && Number.isFinite(upstreamContext) && upstreamContext > 0 ? upstreamContext : Number.MAX_SAFE_INTEGER))
  const contextOptions = [32768, 16384, 8192, 4096, 2048, 1024, 512]
  const kvFor = (tokens: number) => estimateLocalKvCacheGB(tokens, input.ggufMetadata)
  const contextTokens = contextOptions.find((tokens) => tokens <= requested &&
    kvFor(tokens) + Math.min(modelGB, gpuBudgetGB) <= gpuBudgetGB + systemBudgetGB * 0.25) ?? 512
  const estimatedKvCacheGB = kvFor(contextTokens)
  const estimatedTotalGB = Math.ceil((modelGB + estimatedKvCacheGB) * 10) / 10
  const cpuOffload = modelGB > gpuBudgetGB
  const metadataLayers = input.ggufMetadata?.blockCount
  const gpuLayers = typeof metadataLayers === "number" && Number.isFinite(metadataLayers) && metadataLayers > 0
    ? Math.max(0, Math.min(metadataLayers, Math.floor(metadataLayers * Math.min(1, gpuBudgetGB / Math.max(modelGB, 0.1)))))
    : cpuOffload ? Math.max(0, Math.min(99, Math.floor((gpuBudgetGB / Math.max(modelGB, 0.1)) * 40))) : 99
  const cores = Math.max(1, Math.floor(input.logicalCores ?? 4))
  const warnings: string[] = []
  if (input.freeVramGB === undefined || input.availableRamGB === undefined) warnings.push("One or more live free-memory readings were unavailable; using conservative installed-memory headroom for those values.")
  if (cpuOffload && modelGB > gpuBudgetGB + systemBudgetGB) warnings.push("Estimated model weights exceed the combined GPU and available system-memory budgets; choose a smaller quantization.")
  if (cpuOffload) warnings.push("CPU offload is likely. Expect slower generation and monitor Windows memory pressure.")
  if (contextTokens < requested) warnings.push(`Context reduced from ${requested.toLocaleString()} to ${contextTokens.toLocaleString()} tokens to preserve memory.`)
  if (typeof upstreamContext === "number" && Number.isFinite(upstreamContext) && upstreamContext > 0 && (input.requestedContext ?? requested) > upstreamContext) {
    warnings.push(`Requested context capped at the GGUF model limit of ${upstreamContext.toLocaleString()} tokens.`)
  }
  if (input.ggufMetadata?.blockCount && gpuLayers < input.ggufMetadata.blockCount) warnings.push(`GPU layer target is estimated from ${input.ggufMetadata.blockCount} GGUF transformer blocks; confirm actual offload in llama.cpp logs.`)
  if (modelGB === 0) warnings.push("Model file size is unknown; memory plan is a conservative placeholder.")
  return {
    contextTokens,
    gpuLayers,
    threads: Math.max(1, Math.min(cores - 1 || 1, 8)),
    batchSize: contextTokens >= 4096 ? 256 : 128,
    ubatchSize: 128,
    estimatedModelGB: Math.ceil(modelGB * 10) / 10,
    estimatedKvCacheGB,
    estimatedTotalGB,
    gpuBudgetGB: Math.floor(gpuBudgetGB * 10) / 10,
    systemBudgetGB: Math.floor(systemBudgetGB * 10) / 10,
    cpuOffload,
    warnings,
  }
}

export type LocalServerFailureKind = "memory" | "gpu-backend" | "model-format" | "port-conflict" | "unknown"

export type LocalServerRecovery = {
  kind: LocalServerFailureKind
  title: string
  steps: string[]
  retry: { contextTokens?: number; gpuLayers?: number; batchSize?: number; ubatchSize?: number; backend?: "Auto" | "CUDA" | "Vulkan" | "CPU" }
}

/** Returns a conservative retry plan; it never changes settings or starts a server. */
export function recommendLocalServerRecovery(
  output: string,
  current: { contextTokens: number; gpuLayers: number; batchSize: number; ubatchSize: number; backend: "Auto" | "CUDA" | "Vulkan" | "CPU" },
): LocalServerRecovery {
  const context = Math.max(512, Math.floor((Number.isFinite(current.contextTokens) ? current.contextTokens : 4096) / 2 / 256) * 256)
  const gpuLayers = Math.max(0, Math.floor((Number.isFinite(current.gpuLayers) ? current.gpuLayers : 99) / 2))
  const batchSize = Math.max(32, Math.floor((Number.isFinite(current.batchSize) ? current.batchSize : 256) / 2))
  const ubatchSize = Math.max(16, Math.min(batchSize, Math.floor((Number.isFinite(current.ubatchSize) ? current.ubatchSize : 128) / 2)))
  const text = output.toLowerCase()
  if (/out of memory|not enough memory|failed to allocate|alloc(?:ation)? failed|cuda_error_out_of_memory|vk_error_out_of_device_memory/.test(text)) {
    return { kind: "memory", title: "Memory allocation failure", steps: [
      "Retry with context reduced to " + context.toLocaleString() + " tokens.",
      "Reduce GPU layers from " + current.gpuLayers + " to " + gpuLayers + "; use 0 for CPU-only placement if system RAM can hold the model.",
      "Reduce batch / micro-batch to " + batchSize + " / " + ubatchSize + ".",
      "If allocation still fails, choose a smaller GGUF quantization and close memory-heavy applications. Separate GPUs are not treated as pooled VRAM.",
    ], retry: { contextTokens: context, gpuLayers, batchSize, ubatchSize } }
  }
  if (/no device|vulkan.*(?:error|failed)|cuda.*(?:error|failed)|ggml.*backend|failed to initialize.*(?:cuda|vulkan)/.test(text)) {
    return { kind: "gpu-backend", title: "GPU backend initialization failure", steps: [
      "Confirm the selected runtime matches the installed GPU driver and that llama.cpp lists the intended device.",
      "For AMD, retry with Vulkan; for NVIDIA, retry with CUDA or Vulkan if the installed runtime supports it.",
      "If the backend remains unavailable, choose Auto or CPU with GPU layers set to 0. This changes no settings until you apply it.",
    ], retry: { backend: "Auto", gpuLayers: 0 } }
  }
  if (/unsupported.*(?:tensor|architecture)|unknown model|failed to load model|invalid.*gguf|gguf validation failed|metadata inspection failed/.test(text)) {
    return { kind: "model-format", title: "Model compatibility or file validation failure", steps: [
      "Re-check the GGUF download and its metadata sidecar; re-download if the file is incomplete or invalid.",
      "Choose a GGUF architecture and quantization supported by the installed llama.cpp runtime.",
      "Do not repeatedly lower memory settings until the model file and runtime compatibility are confirmed.",
    ], retry: {} }
  }
  if (/address already in use|bind.*failed|only one usage|port.*occupied/.test(text)) {
    return { kind: "port-conflict", title: "Local port conflict", steps: ["Choose a different localhost port (1024–65535) or stop the application currently listening on the selected port."], retry: {} }
  }
  return { kind: "unknown", title: "No known startup failure signature", steps: [
    "Review the latest stdout and stderr lines before changing settings.",
    "As a diagnostic only, try context " + context + ", GPU layers " + gpuLayers + ", and batch / micro-batch " + batchSize + " / " + ubatchSize + ".",
    "If the model is larger than available VRAM, use explicit partial GPU offload; ensure system RAM has sufficient headroom.",
  ], retry: {} }
}
export type LocalServerRecommendation = {
  parameterBillions?: number
  contextTokens: number
  gpuLayers: number
  description: string
}

/**
 * Estimates a conservative llama.cpp starting point from common GGUF model
 * filenames. GPU layer counts are targets, not architecture-independent facts.
 */
export function recommendLocalServerSettings(modelPath: string, profile: LocalModelProfile): LocalServerRecommendation {
  const matches = [...modelPath.matchAll(/(?:^|[^a-z0-9.])(\d+(?:\.\d+)?)\s*b(?:$|[^a-z0-9])/gi)]
  const parameterBillions = matches.length ? Number(matches[0]![1]) : undefined
  const constrained = profile.systemRamGB <= 16 || profile.vramGB <= 12

  if (parameterBillions === undefined) {
    return {
      contextTokens: constrained ? 4096 : 8192,
      gpuLayers: 99,
      description: "Model size was not recognized; using the balanced auto-offload starting point.",
    }
  }

  if (!constrained) {
    return {
      parameterBillions,
      contextTokens: parameterBillions >= 30 ? 4096 : 8192,
      gpuLayers: 99,
      description: "Higher-memory profile: start with automatic GPU offload and adjust after checking server logs.",
    }
  }

  if (parameterBillions >= 30) {
    return { parameterBillions, contextTokens: 2048, gpuLayers: 8, description: "Very large model: minimal GPU offload and 2K context; expect substantial CPU/RAM use and slow generation." }
  }
  if (parameterBillions >= 14) {
    return { parameterBillions, contextTokens: 2048, gpuLayers: 24, description: "Large model: conservative partial offload and 2K context. This may still exceed 16 GB system RAM." }
  }
  if (parameterBillions >= 9) {
    return { parameterBillions, contextTokens: 2048, gpuLayers: 48, description: "Mid-size model: partial GPU offload and 2K context to preserve memory headroom." }
  }
  return {
    parameterBillions,
    contextTokens: 4096,
    gpuLayers: 99,
    description: "Compact model: start with automatic GPU offload and 4K context.",
  }
}

export type SavedLocalInferenceProfile = {
  name: string
  modelPath: string
  port: string
  context: string
  gpuLayers: string
  threads?: string
  batchSize?: string
  ubatchSize?: string
  backend?: "Auto" | "CUDA" | "Vulkan" | "CPU"
  tensorSplit?: string
}

export const localInferenceProfilesStorageKey = "wicked-code.local-inference-profiles.v1"

export function upsertLocalInferenceProfile(
  profiles: SavedLocalInferenceProfile[],
  next: SavedLocalInferenceProfile,
): SavedLocalInferenceProfile[] {
  const name = next.name.trim()
  if (!name) return profiles
  const normalized = { ...next, name }
  const index = profiles.findIndex((item) => item.name.toLowerCase() === name.toLowerCase())
  if (index < 0) return [...profiles, normalized]
  return profiles.map((item, current) => current === index ? normalized : item)
}

export function removeLocalInferenceProfile(
  profiles: SavedLocalInferenceProfile[],
  name: string,
): SavedLocalInferenceProfile[] {
  return profiles.filter((item) => item.name.toLowerCase() !== name.toLowerCase())
}

export function loadLocalInferenceProfiles(): SavedLocalInferenceProfile[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(localInferenceProfilesStorageKey)
    if (!raw) return []
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value.filter((item): item is SavedLocalInferenceProfile =>
      !!item &&
      typeof item === "object" &&
      typeof item.name === "string" &&
      typeof item.modelPath === "string" &&
      typeof item.port === "string" &&
      typeof item.context === "string" &&
      typeof item.gpuLayers === "string" &&
      (item.threads === undefined || typeof item.threads === "string") &&
      (item.batchSize === undefined || typeof item.batchSize === "string") &&
      (item.ubatchSize === undefined || typeof item.ubatchSize === "string") &&
      (item.backend === undefined || item.backend === "Auto" || item.backend === "CUDA" || item.backend === "Vulkan" || item.backend === "CPU") &&
      (item.tensorSplit === undefined || typeof item.tensorSplit === "string"),
    )
  } catch {
    return []
  }
}

export function persistLocalInferenceProfiles(profiles: SavedLocalInferenceProfile[]) {
  if (typeof window === "undefined") return false
  try {
    window.localStorage.setItem(localInferenceProfilesStorageKey, JSON.stringify(profiles))
    return true
  } catch {
    return false
  }
}


export type LocalInferencePerformanceSnapshot = {
  model: string
  /** Stable, human-readable inference settings used for this observation. */
  configuration?: string
  capturedAt: number
  /** Distinguishes repeatable prompt-suite runs from opportunistic server telemetry. */
  source?: "benchmark" | "diagnostics"
  runtimeFingerprint?: string
  hardwareFingerprint?: string
  promptTokensPerSecond?: number
  generationTokensPerSecond?: number
  processWorkingSetMB?: number
  peakMemoryAboveBaselineMB?: number
  medianLatencyMs?: number
  sampleRuns?: number
  uptimeSeconds?: number
}

export const localInferencePerformanceStorageKey = "wicked-code.local-inference-performance.v1"

export type LocalBenchmarkMemoryAssessment = {
  level: "normal" | "elevated" | "high" | "unknown"
  processRamPercent?: number
  message: string
}

/** Compares sampled llama-server working set with installed RAM, not free RAM or VRAM. */
export function assessLocalBenchmarkMemoryPressure(
  peakWorkingSetMB?: number,
  systemRamGB?: number,
): LocalBenchmarkMemoryAssessment {
  if (typeof peakWorkingSetMB !== "number" || !Number.isFinite(peakWorkingSetMB) || peakWorkingSetMB < 0 ||
      typeof systemRamGB !== "number" || !Number.isFinite(systemRamGB) || systemRamGB <= 0) {
    return { level: "unknown", message: "Memory pressure could not be estimated from this run; sampled process RAM and installed system RAM are required." }
  }
  const processRamPercent = Math.round((peakWorkingSetMB / (systemRamGB * 1024)) * 1000) / 10
  if (processRamPercent >= 80) return { level: "high", processRamPercent, message: "High process-memory footprint: the sampled llama-server working set reached at least 80% of installed system RAM. Reduce context/batch or use a smaller quantization, then check Windows memory pressure." }
  if (processRamPercent >= 60) return { level: "elevated", processRamPercent, message: "Elevated process-memory footprint: the sampled llama-server working set reached at least 60% of installed system RAM. Keep an eye on Windows memory pressure during longer sessions." }
  return { level: "normal", processRamPercent, message: "Sampled llama-server working set stayed below 60% of installed system RAM." }
}

export type LocalInferenceConfigurationRecommendation = {
  model: string
  metric: "generation" | "prompt"
  best: LocalInferencePerformanceSnapshot
  slowest: LocalInferencePerformanceSnapshot
  improvementPercent: number
  comparedConfigurations: number
  bestRunCount: number
  bestMedianLatencyMs?: number
  bestPeakWorkingSetMB?: number
  bestPeakMemoryAboveBaselineMB?: number
}

/**
 * Compares only observations for the same model and only when at least two
 * configurations have the same measured throughput metric. This is a
 * directional hint, not a controlled benchmark or an automatic setting change.
 */
export function recommendLocalInferenceConfiguration(
  snapshots: LocalInferencePerformanceSnapshot[],
  modelPath: string,
): LocalInferenceConfigurationRecommendation | undefined {
  const model = modelPath.replace(/\\\\/g, "/").split("/").pop()?.trim().toLowerCase()
  if (!model) return undefined
  const modelCandidates = snapshots.filter((item) =>
    item.model.toLowerCase() === model && !!item.configuration?.trim(),
  )
  // Benchmark history is compared only with benchmark history. Diagnostics remain
  // a fallback when no repeatable benchmark has been recorded for this model.
  const benchmarkCandidates = modelCandidates.filter((item) => item.source === "benchmark")
  const latestBenchmark = benchmarkCandidates.reduce<LocalInferencePerformanceSnapshot | undefined>(
    (latest, item) => !latest || item.capturedAt > latest.capturedAt ? item : latest,
    undefined,
  )
  const compatibleBenchmarks = latestBenchmark
    ? benchmarkCandidates.filter((item) =>
        // Unknown fingerprints are compatible only with other unknown values.
        // Never mix identified and unidentified runtime/hardware observations.
        (item.runtimeFingerprint ?? "") === (latestBenchmark.runtimeFingerprint ?? "") &&
        (item.hardwareFingerprint ?? "") === (latestBenchmark.hardwareFingerprint ?? ""),
      )
    : []
  const candidates = compatibleBenchmarks.length > 0
    ? compatibleBenchmarks
    : modelCandidates.filter((item) => item.source !== "benchmark")
  const generation = candidates.filter((item) =>
    typeof item.generationTokensPerSecond === "number" &&
    Number.isFinite(item.generationTokensPerSecond) &&
    item.generationTokensPerSecond > 0,
  )
  const prompt = candidates.filter((item) =>
    typeof item.promptTokensPerSecond === "number" &&
    Number.isFinite(item.promptTokensPerSecond) &&
    item.promptTokensPerSecond > 0,
  )
  const groupByConfiguration = (items: LocalInferencePerformanceSnapshot[]) => {
    const grouped = new Map<string, LocalInferencePerformanceSnapshot[]>()
    for (const item of items) {
      const key = item.configuration!.trim()
      grouped.set(key, [...(grouped.get(key) ?? []), item])
    }
    return grouped
  }
  // Repeat samples for one setting do not count as independent configurations.
  const generationGroups = groupByConfiguration(generation)
  const promptGroups = groupByConfiguration(prompt)
  const metric = generationGroups.size >= 2 ? "generation" : promptGroups.size >= 2 ? "prompt" : undefined
  if (!metric) return undefined
  const grouped = metric === "generation" ? generationGroups : promptGroups
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b)
    const middle = Math.floor(sorted.length / 2)
    return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
  }
  const aggregates = [...grouped.entries()].map(([configuration, runs]) => {
    const rates = runs.map((item) => metric === "generation" ? item.generationTokensPerSecond! : item.promptTokensPerSecond!)
    const latest = runs.reduce((a, b) => a.capturedAt > b.capturedAt ? a : b)
    const latency = runs.flatMap((item) => item.medianLatencyMs === undefined ? [] : [item.medianLatencyMs])
    const peak = runs.flatMap((item) => item.processWorkingSetMB === undefined ? [] : [item.processWorkingSetMB])
    const peakDelta = runs.flatMap((item) => item.peakMemoryAboveBaselineMB === undefined ? [] : [item.peakMemoryAboveBaselineMB])
    return {
      ...latest,
      configuration,
      ...(metric === "generation" ? { generationTokensPerSecond: median(rates) } : { promptTokensPerSecond: median(rates) }),
      runCount: runs.length,
      medianLatencyMs: latency.length ? median(latency) : undefined,
      peakWorkingSetMB: peak.length ? Math.max(...peak) : undefined,
      peakMemoryAboveBaselineMB: peakDelta.length ? Math.max(...peakDelta) : undefined,
    }
  })
  if (aggregates.length < 2) return undefined
  const rate = (item: typeof aggregates[number]) => metric === "generation" ? item.generationTokensPerSecond! : item.promptTokensPerSecond!
  const best = aggregates.reduce((current, item) => rate(item) > rate(current) ? item : current)
  const slowest = aggregates.reduce((current, item) => rate(item) < rate(current) ? item : current)
  const baseline = rate(slowest)
  if (baseline <= 0) return undefined
  return {
    model: best.model,
    metric,
    best,
    slowest,
    improvementPercent: Math.round(((rate(best) - baseline) / baseline) * 1000) / 10,
    comparedConfigurations: aggregates.length,
    bestRunCount: best.runCount,
    bestMedianLatencyMs: best.medianLatencyMs,
    bestPeakWorkingSetMB: best.peakWorkingSetMB,
    bestPeakMemoryAboveBaselineMB: best.peakMemoryAboveBaselineMB,
  }
}

export function createLocalInferencePerformanceSnapshot(
  modelPath: string,
  telemetry: Omit<LocalInferencePerformanceSnapshot, "model" | "capturedAt">,
  capturedAt = Date.now(),
  configuration?: string,
): LocalInferencePerformanceSnapshot | undefined {
  const model = modelPath.replace(/\\\\/g, "/").split("/").pop()?.trim()
  if (!model) return undefined
  const finite = (value: number | undefined) => value !== undefined && Number.isFinite(value) && value >= 0
  const snapshot: LocalInferencePerformanceSnapshot = { model, capturedAt }
  if (configuration?.trim()) snapshot.configuration = configuration.trim()
  if (typeof telemetry.runtimeFingerprint === "string" && telemetry.runtimeFingerprint.trim()) snapshot.runtimeFingerprint = telemetry.runtimeFingerprint.trim()
  if (typeof telemetry.hardwareFingerprint === "string" && telemetry.hardwareFingerprint.trim()) snapshot.hardwareFingerprint = telemetry.hardwareFingerprint.trim()
  if (finite(telemetry.promptTokensPerSecond)) snapshot.promptTokensPerSecond = telemetry.promptTokensPerSecond
  if (finite(telemetry.generationTokensPerSecond)) snapshot.generationTokensPerSecond = telemetry.generationTokensPerSecond
  if (finite(telemetry.processWorkingSetMB)) snapshot.processWorkingSetMB = telemetry.processWorkingSetMB
  if (finite(telemetry.peakMemoryAboveBaselineMB)) snapshot.peakMemoryAboveBaselineMB = telemetry.peakMemoryAboveBaselineMB
  if (finite(telemetry.medianLatencyMs)) snapshot.medianLatencyMs = telemetry.medianLatencyMs
  if (finite(telemetry.sampleRuns)) snapshot.sampleRuns = telemetry.sampleRuns
  if (finite(telemetry.uptimeSeconds)) snapshot.uptimeSeconds = telemetry.uptimeSeconds
  if (snapshot.promptTokensPerSecond === undefined && snapshot.generationTokensPerSecond === undefined) return undefined
  return snapshot
}

export function upsertLocalInferencePerformanceSnapshot(
  snapshots: LocalInferencePerformanceSnapshot[],
  next: LocalInferencePerformanceSnapshot,
): LocalInferencePerformanceSnapshot[] {
  const sameModel = (item: LocalInferencePerformanceSnapshot) => item.model.toLowerCase() === next.model.toLowerCase()
  const sameConfiguration = (item: LocalInferencePerformanceSnapshot) => (item.configuration ?? "default") === (next.configuration ?? "default") && (item.runtimeFingerprint ?? "unknown-runtime") === (next.runtimeFingerprint ?? "unknown-runtime") && (item.hardwareFingerprint ?? "unknown-hardware") === (next.hardwareFingerprint ?? "unknown-hardware")
  const sameSource = (item: LocalInferencePerformanceSnapshot) => (item.source ?? "diagnostics") === (next.source ?? "diagnostics")
  const matching = snapshots.filter((item) => sameModel(item) && sameConfiguration(item) && sameSource(item))
  // Keep five independent benchmark runs per configuration; opportunistic
  // diagnostics continue to replace their previous observation.
  const retained = next.source === "benchmark"
    ? [...matching, next].sort((a, b) => b.capturedAt - a.capturedAt).slice(0, 5).concat(
        snapshots.filter((item) => !(sameModel(item) && sameConfiguration(item) && sameSource(item))),
      )
    : [next, ...snapshots.filter((item) => !(sameModel(item) && sameConfiguration(item) && sameSource(item)))]
  const modelConfigurationCounts = new Map<string, Set<string>>()
  const modelRunCounts = new Map<string, Map<string, number>>()
  return retained.sort((a, b) => b.capturedAt - a.capturedAt).filter((item) => {
    const modelKey = item.model.toLowerCase()
    const configKey = item.configuration ?? "default"
    const configs = modelConfigurationCounts.get(modelKey) ?? new Set<string>()
    const runs = modelRunCounts.get(modelKey) ?? new Map<string, number>()
    const count = runs.get(configKey) ?? 0
    if (!configs.has(configKey) && configs.size >= 5) return false
    if (count >= (item.source === "benchmark" ? 5 : 1)) return false
    configs.add(configKey)
    runs.set(configKey, count + 1)
    modelConfigurationCounts.set(modelKey, configs)
    modelRunCounts.set(modelKey, runs)
    return true
  }).slice(0, 100)
}

export function loadLocalInferencePerformanceSnapshots(): LocalInferencePerformanceSnapshot[] {
  if (typeof window === "undefined") return []
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(localInferencePerformanceStorageKey) ?? "[]")
    if (!Array.isArray(value)) return []
    return value.filter((item): item is LocalInferencePerformanceSnapshot =>
      !!item && typeof item === "object" && typeof item.model === "string" &&
      typeof item.capturedAt === "number" && Number.isFinite(item.capturedAt) &&
      (item.configuration === undefined || typeof item.configuration === "string") &&
      (item.source === undefined || item.source === "benchmark" || item.source === "diagnostics") &&
      (item.runtimeFingerprint === undefined || typeof item.runtimeFingerprint === "string") &&
      (item.hardwareFingerprint === undefined || typeof item.hardwareFingerprint === "string") &&
      (item.promptTokensPerSecond === undefined || (typeof item.promptTokensPerSecond === "number" && Number.isFinite(item.promptTokensPerSecond) && item.promptTokensPerSecond >= 0)) &&
      (item.generationTokensPerSecond === undefined || (typeof item.generationTokensPerSecond === "number" && Number.isFinite(item.generationTokensPerSecond) && item.generationTokensPerSecond >= 0)) &&
      (item.processWorkingSetMB === undefined || (typeof item.processWorkingSetMB === "number" && Number.isFinite(item.processWorkingSetMB) && item.processWorkingSetMB >= 0)) &&
      (item.uptimeSeconds === undefined || (typeof item.uptimeSeconds === "number" && Number.isFinite(item.uptimeSeconds) && item.uptimeSeconds >= 0)),
    ).slice(0, 40)
  } catch { return [] }
}

export function persistLocalInferencePerformanceSnapshots(snapshots: LocalInferencePerformanceSnapshot[]) {
  if (typeof window === "undefined") return false
  try {
    window.localStorage.setItem(localInferencePerformanceStorageKey, JSON.stringify(snapshots.slice(0, 40)))
    return true
  } catch { return false }
}
