import { expect, test } from "bun:test"
import { localInferenceDefaults, recommendLocalModels } from "./local-model-profile"

const windowsAmd = { platform: "windows", gpuVendor: "amd", vramGB: 12, systemRamGB: 16 } as const

test("Windows AMD 12 GB / 16 GB defaults to Vulkan GGUF with conservative context", () => {
  const settings = localInferenceDefaults(windowsAmd)
  expect(settings.backend).toBe("llama.cpp CUDA (driver-compatible) / Vulkan fallback")
  expect(settings.format).toBe("GGUF")
  expect(settings.quantization).toBe("Q4_K_M")
  expect(settings.contextTokens).toBe(4096)
  expect(settings.reserveVramGB).toBe(2)
  expect(settings.reserveSystemRamGB).toBe(4)
})

test("the constrained profile prefers 4B and 7B models and flags 14B as a poor fit", () => {
  const models = recommendLocalModels(windowsAmd)
  expect(models.filter((model) => model.fit === "best").map((model) => model.name)).toEqual([
    "Huihui Qwen 3.5 4B Abliterated",
    "Qwen 2.5 Coder 7B",
  ])
  expect(models.find((model) => model.name === "Qwen 2.5 Coder 14B")?.fit).toBe("avoid")
})

test("Windows NVIDIA profiles prefer CUDA with a Vulkan fallback", () => {
  const settings = localInferenceDefaults({ platform: "windows", gpuVendor: "nvidia", vramGB: 12, systemRamGB: 16 })
  expect(settings.backend).toBe("llama.cpp Vulkan")
  expect(settings.contextTokens).toBe(4096)
})
