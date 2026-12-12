import { expect, test } from "bun:test"
import { assessLocalModelVariant, classifyLocalQuantization, estimateLocalKvCacheGB, planLocalInference, parseLocalHardwareReport, localInferenceDefaults, recommendLocalModels, recommendLocalServerRecovery, removeLocalInferenceProfile, upsertLocalInferenceProfile, createLocalInferencePerformanceSnapshot, upsertLocalInferencePerformanceSnapshot, assessLocalBenchmarkMemoryPressure } from "./local-model-profile"

const windowsAmd = { platform: "windows", gpuVendor: "amd", vramGB: 12, systemRamGB: 16 } as const

test("Windows AMD 12 GB / 16 GB defaults to Vulkan GGUF with conservative context", () => {
  const settings = localInferenceDefaults(windowsAmd)
  expect(settings.backend).toBe("llama.cpp Vulkan")
  expect(settings.format).toBe("GGUF")
  expect(settings.quantization).toBe("Q4_K_M")
  expect(settings.contextTokens).toBe(4096)
  expect(settings.reserveVramGB).toBe(2)
  expect(settings.reserveSystemRamGB).toBe(4)
})

test("the constrained profile recommends compact abliterated and coding models and flags larger models", () => {
  const models = recommendLocalModels(windowsAmd)
  expect(models.filter((model) => model.fit === "best").map((model) => model.name)).toEqual([
    "Dolphin 3.0 Qwen 2.5 3B",
    "Huihui Qwen 3.5 2B Abliterated",
    "Huihui Qwen 3.5 4B Abliterated",
    "Qwen 2.5 Coder 7B",
    "Qwen 2.5 Coder 3B",
    "StarCoder2 3B",
  ])
  expect(models.find((model) => model.name === "Huihui Qwen 3.5 9B Abliterated")?.fit).toBe("possible")
  expect(models.find((model) => model.name === "DeepSeek R1 Distill Qwen 7B")?.fit).toBe("possible")
  expect(models.find((model) => model.name === "Huihui Qwen 3.5 27B Abliterated")?.fit).toBe("avoid")
  expect(models.find((model) => model.name === "Huihui Qwen 3.5 35B A3B Abliterated")?.fit).toBe("avoid")
  expect(models.find((model) => model.name === "Qwen 2.5 Coder 14B")?.fit).toBe("avoid")
})

test("Windows NVIDIA profiles prefer CUDA with a Vulkan fallback", () => {
  const settings = localInferenceDefaults({ platform: "windows", gpuVendor: "nvidia", vramGB: 12, systemRamGB: 16 })
  expect(settings.backend).toBe("llama.cpp CUDA (driver-compatible) / Vulkan fallback")
  expect(settings.contextTokens).toBe(4096)
})


test("local inference presets provide safe, balanced, and memory-capped quality modes", async () => {
  const { localInferencePresets, resolveLocalInferencePreset } = await import("./local-model-profile")
  expect(localInferencePresets.map((preset) => preset.id)).toEqual(["safe", "balanced", "quality"])
  expect(resolveLocalInferencePreset("safe", windowsAmd).contextTokens).toBe(2048)
  expect(resolveLocalInferencePreset("balanced", windowsAmd).contextTokens).toBe(4096)
  expect(resolveLocalInferencePreset("quality", windowsAmd).contextTokens).toBe(4096)
  expect(resolveLocalInferencePreset("quality", { platform: "linux", gpuVendor: "nvidia", vramGB: 24, systemRamGB: 64 }).contextTokens).toBe(8192)
})

test("model-aware server settings choose conservative offload for constrained hardware", async () => {
  const { recommendLocalServerSettings } = await import("./local-model-profile")
  expect(recommendLocalServerSettings("Qwen2.5-Coder-7B-Q4_K_M.gguf", windowsAmd)).toMatchObject({
    parameterBillions: 7,
    contextTokens: 4096,
    gpuLayers: 99,
  })
  expect(recommendLocalServerSettings("Huihui-Qwen-9B-Q4_K_M.gguf", windowsAmd)).toMatchObject({
    parameterBillions: 9,
    contextTokens: 2048,
    gpuLayers: 48,
  })
  expect(recommendLocalServerSettings("Coder-14B-Q4.gguf", windowsAmd)).toMatchObject({
    parameterBillions: 14,
    contextTokens: 2048,
    gpuLayers: 24,
  })
  expect(recommendLocalServerSettings("Unknown-Model-Q4.gguf", windowsAmd)).toMatchObject({
    contextTokens: 4096,
    gpuLayers: 99,
  })
})

test("saved inference profiles replace case-insensitive names and can be removed", () => {
  const initial = [{ name: "AMD Daily", modelPath: "a.gguf", port: "12345", context: "4096", gpuLayers: "99" }]
  const updated = upsertLocalInferenceProfile(initial, {
    name: "amd daily", modelPath: "b.gguf", port: "12346", context: "2048", gpuLayers: "48", threads: "8", batchSize: "256", ubatchSize: "128", backend: "Vulkan", tensorSplit: "2,1",
  })
  expect(updated).toHaveLength(1)
  expect(updated[0]).toMatchObject({ name: "amd daily", modelPath: "b.gguf", port: "12346", threads: "8", batchSize: "256", ubatchSize: "128", backend: "Vulkan", tensorSplit: "2,1" })
  expect(removeLocalInferenceProfile(updated, "AMD DAILY")).toEqual([])
})


test("GGUF variant assessment distinguishes GPU fit, CPU offload, and oversized files", () => {
  const gb = 1024 ** 3
  expect(assessLocalModelVariant(5 * gb, windowsAmd)).toMatchObject({ status: "gpu-fit", availableVramGB: 10, availableSystemRamGB: 12 })
  expect(assessLocalModelVariant(12 * gb, windowsAmd).status).toBe("cpu-offload")
  expect(assessLocalModelVariant(24 * gb, windowsAmd).status).toBe("not-recommended")
  expect(assessLocalModelVariant(0, windowsAmd).status).toBe("unknown")
})


test("hardware report parser applies detected AMD GPU and system memory", () => {
  const report = parseLocalHardwareReport('HARDWARE_JSON:{"platform":"windows","gpuVendor":"amd","vramGB":12,"vramSource":"WMI","freeVramGB":7.5,"freeVramSource":"amdsmi","systemRamGB":16,"availableRamGB":9.25,"gpuAdapters":[{"name":"AMD Radeon","driverVersion":"1.2"}]}')
  expect(report?.profile).toEqual({ platform: "windows", gpuVendor: "amd", vramGB: 12, systemRamGB: 16 })
  expect(report?.vramDetected).toBe(true)
  expect(report?.freeVramGB).toBe(7.5)
  expect(report?.availableRamGB).toBe(9.25)
  expect(report?.gpuAdapters[0]?.name).toBe("AMD Radeon")
})

test("hardware report parser preserves individual GPU VRAM without pooling adapters", () => {
  const report = parseLocalHardwareReport('HARDWARE_JSON:{"platform":"windows","gpuVendor":"nvidia","vramGB":8,"vramSource":"nvidia-smi (primary adapter)","freeVramGB":5.5,"freeVramSource":"nvidia-smi (primary adapter)","gpuDeviceCount":2,"gpuDevices":[{"index":0,"name":"RTX A","totalVramGB":8,"freeVramGB":5.5,"driverVersion":"560.1","memorySource":"nvidia-smi"},{"index":1,"name":"RTX B","totalVramGB":12,"freeVramGB":9,"driverVersion":"560.1","memorySource":"nvidia-smi"}],"systemRamGB":32,"availableRamGB":20}')
  expect(report?.gpuDeviceCount).toBe(2)
  expect(report?.gpuDevices).toHaveLength(2)
  expect(report?.gpuDevices[0]).toMatchObject({ index: 0, name: "RTX A", totalVramGB: 8, freeVramGB: 5.5 })
  expect(report?.gpuDevices[1]).toMatchObject({ index: 1, name: "RTX B", totalVramGB: 12, freeVramGB: 9 })
  expect(report?.profile.vramGB).toBe(8)
})

test("hardware report parser preserves fallback VRAM when Windows cannot report it", () => {
  const report = parseLocalHardwareReport('HARDWARE_JSON:{"platform":"windows","gpuVendor":"nvidia","vramGB":null,"vramSource":"unavailable","systemRamGB":32}', windowsAmd)
  expect(report?.profile).toEqual({ platform: "windows", gpuVendor: "nvidia", vramGB: 12, systemRamGB: 32 })
  expect(report?.vramDetected).toBe(false)
  expect(parseLocalHardwareReport("not a hardware report")).toBeUndefined()
})


test("adaptive inference plan reduces memory pressure and exposes CPU offload", () => {
  const gb = 1024 ** 3
  const plan = planLocalInference({
    modelBytes: 8 * gb,
    profile: windowsAmd,
    freeVramGB: 9,
    availableRamGB: 10,
    requestedContext: 8192,
    logicalCores: 16,
  })
  expect(plan.cpuOffload).toBe(true)
  expect(plan.gpuBudgetGB).toBeLessThanOrEqual(9)
  expect(plan.contextTokens).toBeLessThanOrEqual(8192)
  expect(plan.threads).toBe(8)
  expect(plan.warnings.length).toBeGreaterThan(0)
})

test("adaptive inference plan handles unknown file sizes safely", () => {
  const plan = planLocalInference({ modelBytes: 0, profile: windowsAmd })
  expect(plan.estimatedModelGB).toBe(0)
  expect(plan.warnings.some((warning) => warning.includes("unknown"))).toBe(true)
})


test("GGUF architecture metadata estimates KV cache and caps context to the model limit", () => {
  const metadata = {
    architecture: "qwen2",
    contextLength: 32768,
    blockCount: 28,
    embeddingLength: 3584,
    attentionHeadCount: 28,
    attentionKvHeadCount: 4,
  }
  const kv = estimateLocalKvCacheGB(4096, metadata)
  expect(kv).toBeGreaterThan(0)
  expect(kv).toBeLessThan(1)
  const gb = 1024 ** 3
  const plan = planLocalInference({
    modelBytes: 5 * gb,
    profile: windowsAmd,
    freeVramGB: 9,
    availableRamGB: 10,
    requestedContext: 65536,
    ggufMetadata: { ...metadata, contextLength: 8192 },
  })
  expect(plan.contextTokens).toBeLessThanOrEqual(8192)
  expect(plan.gpuLayers).toBeLessThanOrEqual(28)
  expect(plan.warnings.some((warning) => warning.includes("GGUF model limit"))).toBe(true)
  expect(plan.warnings.some((warning) => warning.includes("transformer blocks"))).toBe(true)
})

test("GGUF metadata-free KV estimates retain a conservative fallback", () => {
  expect(estimateLocalKvCacheGB(4096)).toBeGreaterThan(0)
  expect(estimateLocalKvCacheGB(0)).toBe(0)
})


test("model compatibility assessment includes architecture, quantization, KV cache, and backend guidance", () => {
  const gb = 1024 ** 3
  const amd = assessLocalModelVariant(4 * gb, windowsAmd, {
    filename: "Qwen2.5-Coder-7B-Q4_K_M.gguf",
    metadata: { architecture: "qwen2", contextLength: 32768, blockCount: 28, embeddingLength: 3584, attentionHeadCount: 28, attentionKvHeadCount: 4 },
    contextTokens: 8192,
  })
  expect(amd.recommendedBackend).toBe("Vulkan")
  expect(amd.architectureSupport).toBe("known")
  expect(amd.quantization).toBe("Q4_K_M")
  expect(amd.estimatedKvCacheGB).toBeGreaterThan(0)
  expect(amd.description).toContain("8,192-token")
  const nvidia = assessLocalModelVariant(4 * gb, { ...windowsAmd, gpuVendor: "nvidia" }, { filename: "model-IQ4_NL.gguf" })
  expect(nvidia.recommendedBackend).toBe("CUDA")
  expect(nvidia.quantization).toBe("IQ4_NL")
  expect(nvidia.warnings.some((warning) => warning.includes("Vulkan is the fallback"))).toBe(true)
  const unknown = assessLocalModelVariant(4 * gb, windowsAmd, { metadata: { architecture: "brand_new_arch" } })
  expect(unknown.architectureSupport).toBe("unverified")
  expect(unknown.warnings.some((warning) => warning.includes("not in Wicked Code"))).toBe(true)
})

test("GGUF quantization classifier handles common K-quants, IQ, and missing tags", () => {
  expect(classifyLocalQuantization("model-Q4_K_M.gguf")).toBe("Q4_K_M")
  expect(classifyLocalQuantization("model-IQ3_M.gguf")).toBe("IQ3_M")
  expect(classifyLocalQuantization("model-Q8_0.gguf")).toBe("Q8_0")
  expect(classifyLocalQuantization("model-f16.gguf")).toBeUndefined()
})


test("startup recovery classifies allocation failures and proposes conservative settings", () => {
  const recovery = recommendLocalServerRecovery("CUDA error: out of memory; failed to allocate buffer", { contextTokens: 8192, gpuLayers: 80, batchSize: 256, ubatchSize: 128, backend: "CUDA" })
  expect(recovery.kind).toBe("memory")
  expect(recovery.retry).toEqual({ contextTokens: 4096, gpuLayers: 40, batchSize: 128, ubatchSize: 64 })
  expect(recovery.steps.join(" ")).toContain("not treated as pooled VRAM")
})

test("startup recovery distinguishes backend, invalid model, port, and unknown failures", () => {
  const current = { contextTokens: 4096, gpuLayers: 99, batchSize: 256, ubatchSize: 128, backend: "Auto" as const }
  expect(recommendLocalServerRecovery("Vulkan device initialization failed", current).kind).toBe("gpu-backend")
  expect(recommendLocalServerRecovery("GGUF validation failed: invalid file signature", current).kind).toBe("model-format")
  expect(recommendLocalServerRecovery("address already in use", current).kind).toBe("port-conflict")
  const unknown = recommendLocalServerRecovery("unexpected exit", current)
  expect(unknown.kind).toBe("unknown")
  expect(unknown.retry).toEqual({})
})

test("performance snapshots retain real throughput only and replace by model", () => {
  const first = createLocalInferencePerformanceSnapshot("C:\\models\\qwen3.gguf", { generationTokensPerSecond: 31.5, processWorkingSetMB: 2048 }, 100, "backend=Vulkan · context=4096")
  expect(first).toEqual({ model: "qwen3.gguf", configuration: "backend=Vulkan · context=4096", capturedAt: 100, generationTokensPerSecond: 31.5, processWorkingSetMB: 2048 })
  expect(createLocalInferencePerformanceSnapshot("qwen.gguf", { processWorkingSetMB: 100 }, 101)).toBeUndefined()
  const second = createLocalInferencePerformanceSnapshot("C:/models/QWEN3.gguf", { promptTokensPerSecond: 120 }, 200, "backend=CUDA · context=4096")!
  const result = upsertLocalInferencePerformanceSnapshot([first!], second)
  expect(result).toHaveLength(2)
  expect(result[0]).toEqual(second)
  const replaced = upsertLocalInferencePerformanceSnapshot(result, { ...second, capturedAt: 300, promptTokensPerSecond: 125 })
  expect(replaced).toHaveLength(2)
  expect(replaced[0]?.promptTokensPerSecond).toBe(125)
  expect(upsertLocalInferencePerformanceSnapshot(result, { ...second, model: "other.gguf" })).toHaveLength(3)
})

test("performance history retains only five configurations per model and caps total history", () => {
  let snapshots = [] as ReturnType<typeof upsertLocalInferencePerformanceSnapshot>
  for (let index = 0; index < 7; index++) {
    snapshots = upsertLocalInferencePerformanceSnapshot(snapshots, {
      model: "same.gguf",
      configuration: `configuration=${index}`,
      capturedAt: index,
      generationTokensPerSecond: 10 + index,
    })
  }
  expect(snapshots).toHaveLength(5)
  expect(snapshots.map((item) => item.configuration)).toEqual([
    "configuration=6", "configuration=5", "configuration=4", "configuration=3", "configuration=2",
  ])
  for (let index = 0; index < 45; index++) {
    snapshots = upsertLocalInferencePerformanceSnapshot(snapshots, {
      model: `model-${index}.gguf`,
      configuration: "default",
      capturedAt: index,
      generationTokensPerSecond: 1,
    })
  }
  expect(snapshots.length).toBeLessThanOrEqual(40)
})


test("benchmark history retains five runs per configuration and recommendations use per-configuration medians", async () => {
  const { recommendLocalInferenceConfiguration } = await import("./local-model-profile")
  let history = [] as ReturnType<typeof upsertLocalInferencePerformanceSnapshot>
  for (const [index, rate] of [20, 22, 21, 24, 23, 100].entries()) {
    history = upsertLocalInferencePerformanceSnapshot(history, {
      model: "qwen.gguf", configuration: "backend=Vulkan", source: "benchmark",
      capturedAt: index + 1, generationTokensPerSecond: rate, medianLatencyMs: 100 + index,
    })
  }
  expect(history.filter((item) => item.configuration === "backend=Vulkan")).toHaveLength(5)
  for (const [index, rate] of [30, 32, 31].entries()) {
    history = upsertLocalInferencePerformanceSnapshot(history, {
      model: "qwen.gguf", configuration: "backend=CUDA", source: "benchmark",
      capturedAt: 10 + index, generationTokensPerSecond: rate, medianLatencyMs: 80 + index,
      processWorkingSetMB: 5000 + index * 100, peakMemoryAboveBaselineMB: 700 + index * 10,
    })
  }
  const result = recommendLocalInferenceConfiguration(history, "qwen.gguf")
  expect(result).toMatchObject({
    metric: "generation", comparedConfigurations: 2, bestRunCount: 3,
    best: { configuration: "backend=CUDA", generationTokensPerSecond: 31, medianLatencyMs: 81 },
    bestPeakWorkingSetMB: 5200, bestPeakMemoryAboveBaselineMB: 720,
  })
})

test("performance snapshots preserve runtime and hardware fingerprints", () => {
  const snapshot = createLocalInferencePerformanceSnapshot("qwen.gguf", {
    generationTokensPerSecond: 42,
    runtimeFingerprint: "sha256:runtime-build-a",
    hardwareFingerprint: "llama-device-list-a",
  }, 123, "backend=Vulkan")
  expect(snapshot).toMatchObject({
    runtimeFingerprint: "sha256:runtime-build-a",
    hardwareFingerprint: "llama-device-list-a",
  })
  const history = upsertLocalInferencePerformanceSnapshot([], { ...snapshot!, source: "benchmark" })
  const next = upsertLocalInferencePerformanceSnapshot(history, {
    ...snapshot!, source: "benchmark", capturedAt: 124,
    runtimeFingerprint: "sha256:runtime-build-b",
  })
  expect(next).toHaveLength(2)
})

test("benchmark comparisons do not mix different runtime or GPU fingerprints", async () => {
  const { recommendLocalInferenceConfiguration } = await import("./local-model-profile")
  const base = [
    { model: "qwen.gguf", configuration: "backend=Vulkan", source: "benchmark" as const, runtimeFingerprint: "runtime-a", hardwareFingerprint: "gpu-a", capturedAt: 1, generationTokensPerSecond: 20 },
    { model: "qwen.gguf", configuration: "backend=CUDA", source: "benchmark" as const, runtimeFingerprint: "runtime-a", hardwareFingerprint: "gpu-a", capturedAt: 2, generationTokensPerSecond: 30 },
  ]
  expect(recommendLocalInferenceConfiguration(base, "qwen.gguf")).toMatchObject({ comparedConfigurations: 2, best: { generationTokensPerSecond: 30 } })
  const afterRuntimeUpdate = [
    ...base,
    { model: "qwen.gguf", configuration: "backend=Vulkan", source: "benchmark" as const, runtimeFingerprint: "runtime-b", hardwareFingerprint: "gpu-a", capturedAt: 3, generationTokensPerSecond: 40 },
  ]
  expect(recommendLocalInferenceConfiguration(afterRuntimeUpdate, "qwen.gguf")).toBeUndefined()
  const afterHardwareUpdate = [
    ...base,
    { model: "qwen.gguf", configuration: "backend=Vulkan", source: "benchmark" as const, runtimeFingerprint: "runtime-a", hardwareFingerprint: "gpu-b", capturedAt: 4, generationTokensPerSecond: 50 },
  ]
  expect(recommendLocalInferenceConfiguration(afterHardwareUpdate, "qwen.gguf")).toBeUndefined()
})

test("benchmark comparisons do not mix identified and unidentified runtime fingerprints", async () => {
  const { recommendLocalInferenceConfiguration } = await import("./local-model-profile")
  const observations = [
    { model: "qwen.gguf", configuration: "backend=Vulkan", source: "benchmark" as const, capturedAt: 1, generationTokensPerSecond: 20 },
    { model: "qwen.gguf", configuration: "backend=CUDA", source: "benchmark" as const, capturedAt: 2, generationTokensPerSecond: 30, runtimeFingerprint: "runtime-a", hardwareFingerprint: "gpu-a" },
  ]
  expect(recommendLocalInferenceConfiguration(observations, "qwen.gguf")).toBeUndefined()
})

test("repeat samples from one configuration do not block fallback to a comparable prompt metric", async () => {
  const { recommendLocalInferenceConfiguration } = await import("./local-model-profile")
  const result = recommendLocalInferenceConfiguration([
    { model: "qwen.gguf", configuration: "backend=Vulkan", source: "benchmark", capturedAt: 1, generationTokensPerSecond: 20, promptTokensPerSecond: 100 },
    { model: "qwen.gguf", configuration: "backend=Vulkan", source: "benchmark", capturedAt: 2, generationTokensPerSecond: 21, promptTokensPerSecond: 110 },
    { model: "qwen.gguf", configuration: "backend=CUDA", source: "benchmark", capturedAt: 3, promptTokensPerSecond: 130 },
  ], "qwen.gguf")
  expect(result).toMatchObject({ metric: "prompt", comparedConfigurations: 2, best: { configuration: "backend=CUDA", promptTokensPerSecond: 130 } })
})

test("benchmark memory assessment is explicit about unknown, elevated, and high process footprints", () => {
  expect(assessLocalBenchmarkMemoryPressure().level).toBe("unknown")
  expect(assessLocalBenchmarkMemoryPressure(10_000, 16).level).toBe("elevated")
  expect(assessLocalBenchmarkMemoryPressure(14_000, 16).level).toBe("high")
  expect(assessLocalBenchmarkMemoryPressure(2_000, 16).level).toBe("normal")
  expect(assessLocalBenchmarkMemoryPressure(14_000, 16).message).toContain("installed system RAM")
})

test("configuration recommendations compare only the same model and shared throughput metrics", async () => {
  const { recommendLocalInferenceConfiguration } = await import("./local-model-profile")
  const snapshots = [
    { model: "qwen.gguf", configuration: "backend=Vulkan", capturedAt: 1, generationTokensPerSecond: 20 },
    { model: "QWEN.GGUF", configuration: "backend=CUDA", capturedAt: 2, generationTokensPerSecond: 30 },
    { model: "other.gguf", configuration: "backend=CPU", capturedAt: 3, generationTokensPerSecond: 100 },
  ]
  const recommendation = recommendLocalInferenceConfiguration(snapshots, "C:/models/qwen.gguf")
  expect(recommendation).toMatchObject({
    metric: "generation",
    best: { configuration: "backend=CUDA", generationTokensPerSecond: 30 },
    slowest: { configuration: "backend=Vulkan", generationTokensPerSecond: 20 },
    improvementPercent: 50,
    comparedConfigurations: 2,
  })
})

test("benchmark recommendations never mix repeatable benchmark runs with diagnostics telemetry", async () => {
  const { recommendLocalInferenceConfiguration } = await import("./local-model-profile")
  const snapshots = [
    { model: "qwen.gguf", configuration: "context=4096", capturedAt: 1, source: "benchmark" as const, generationTokensPerSecond: 22 },
    { model: "qwen.gguf", configuration: "context=8192", capturedAt: 2, source: "diagnostics" as const, generationTokensPerSecond: 90 },
  ]
  expect(recommendLocalInferenceConfiguration(snapshots, "qwen.gguf")).toBeUndefined()
  const withSecondBenchmark = [
    ...snapshots,
    { model: "qwen.gguf", configuration: "context=2048", capturedAt: 3, source: "benchmark" as const, generationTokensPerSecond: 28 },
  ]
  expect(recommendLocalInferenceConfiguration(withSecondBenchmark, "qwen.gguf")).toMatchObject({
    metric: "generation",
    best: { configuration: "context=2048", generationTokensPerSecond: 28 },
    slowest: { configuration: "context=4096", generationTokensPerSecond: 22 },
    comparedConfigurations: 2,
  })
})

test("configuration recommendations require two comparable configured measurements", async () => {
  const { recommendLocalInferenceConfiguration } = await import("./local-model-profile")
  expect(recommendLocalInferenceConfiguration([
    { model: "qwen.gguf", capturedAt: 1, generationTokensPerSecond: 20 },
    { model: "qwen.gguf", configuration: "backend=CUDA", capturedAt: 2, generationTokensPerSecond: 30 },
  ], "qwen.gguf")).toBeUndefined()
  expect(recommendLocalInferenceConfiguration([
    { model: "qwen.gguf", configuration: "backend=Vulkan", capturedAt: 1, generationTokensPerSecond: 20 },
    { model: "qwen.gguf", configuration: "backend=CUDA", capturedAt: 2, promptTokensPerSecond: 30 },
  ], "qwen.gguf")).toBeUndefined()
  expect(recommendLocalInferenceConfiguration([
    { model: "qwen.gguf", configuration: "backend=Vulkan", capturedAt: 1, promptTokensPerSecond: 0 },
    { model: "qwen.gguf", configuration: "backend=CUDA", capturedAt: 2, promptTokensPerSecond: 0 },
  ], "qwen.gguf")).toBeUndefined()
})
