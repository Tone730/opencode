export type LocalModelProfile = {
  platform: "windows" | "linux" | "macos" | "unknown"
  gpuVendor: "amd" | "nvidia" | "intel" | "apple" | "unknown"
  vramGB: number
  systemRamGB: number
}

export type LocalModelRecommendation = {
  id: string
  name: string
  size: string
  fit: "best" | "possible" | "avoid"
  reason: string
  url: string
}

const recommendations: LocalModelRecommendation[] = [
  {
    id: "huihui-ai/Huihui-Qwen3.5-4B-abliterated-GGUF",
    name: "Huihui Qwen 3.5 4B Abliterated",
    size: "Q4 GGUF · roughly 3 GB class",
    fit: "best",
    reason: "Small enough to leave room for context cache and Windows desktop memory; community fine-tune with reduced refusals.",
    url: "https://huggingface.co/huihui-ai/Huihui-Qwen3.5-4B-abliterated-GGUF",
  },
  {
    id: "Qwen/Qwen2.5-Coder-7B-Instruct-GGUF",
    name: "Qwen 2.5 Coder 7B",
    size: "Q4 GGUF · roughly 5 GB class",
    fit: "best",
    reason: "Strong practical coding size for a 12 GB GPU; start with a 4K context and leave some VRAM for the display driver.",
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF",
  },
  {
    id: "huihui-ai/Huihui-Qwen3.5-9B-abliterated",
    name: "Huihui Qwen 3.5 9B Abliterated",
    size: "Q4 GGUF required · roughly 6–7 GB class",
    fit: "possible",
    reason: "Can fit with a suitable quantization and conservative context, but memory headroom is tighter; prefer partial CPU offload if needed.",
    url: "https://huggingface.co/huihui-ai/Huihui-Qwen3.5-9B-abliterated",
  },
  {
    id: "Qwen/Qwen2.5-Coder-14B-Instruct-GGUF",
    name: "Qwen 2.5 Coder 14B",
    size: "Q4 GGUF · roughly 9–10 GB class",
    fit: "avoid",
    reason: "Not a good default for 12 GB VRAM plus 16 GB system RAM once context cache, Windows, and the desktop are accounted for.",
    url: "https://huggingface.co/Qwen/Qwen2.5-Coder-14B-Instruct-GGUF",
  },
]

export function recommendLocalModels(profile: LocalModelProfile): LocalModelRecommendation[] {
  const constrained = profile.systemRamGB <= 16 || profile.vramGB <= 12
  return recommendations.map((item) => {
    if (!constrained) return item
    if (item.fit === "best") return item
    if (item.fit === "possible" && profile.vramGB >= 10 && profile.systemRamGB >= 16) return item
    return { ...item, fit: "avoid" }
  })
}

export function localInferenceDefaults(profile: LocalModelProfile) {
  const lowMemory = profile.systemRamGB <= 16
  return {
    backend: profile.platform === "windows" && profile.gpuVendor === "nvidia" ? "llama.cpp CUDA (driver-compatible) / Vulkan fallback" : profile.platform === "windows" && profile.gpuVendor === "amd" ? "llama.cpp Vulkan" : "llama.cpp",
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
    ],
  } as const
}
