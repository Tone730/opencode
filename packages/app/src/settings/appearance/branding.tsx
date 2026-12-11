import { Component, For, onCleanup, onMount, Show, createSignal } from "solid-js"
import { SettingsRow } from "@/settings/row"
import { SettingsList } from "@/settings/list"
import { OpenCodeLogo } from "@/providers/opencode-logo"
import { clearBackgroundMedia, loadBackgroundMedia, saveBackgroundMedia } from "./background"

const LOGO_KEY = "wicked-code.custom-logo"
const BACKGROUND_KEY = "wicked-code.custom-background"
const CHANGE_EVENT = "wicked-code-branding-change"
const BACKGROUND_OPACITY_KEY = "wicked-code.background-opacity"
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const MAX_BACKGROUND_BYTES = 100 * 1024 * 1024

function detectedMediaType(file: File): string {
  // Some browsers and file providers report a generic MIME type even for known extensions.
  const extension = file.name.split(".").pop()?.toLowerCase()
  if (extension === "gif") return "image/gif"
  if (["jpg", "jpeg"].includes(extension ?? "")) return "image/jpeg"
  if (extension === "png") return "image/png"
  if (extension === "webp") return "image/webp"
  if (extension === "avif") return "image/avif"
  if (extension === "svg") return "image/svg+xml"
  if (extension === "mp4" || extension === "m4v") return "video/mp4"
  if (extension === "webm") return "video/webm"
  if (extension === "mov") return "video/quicktime"
  if (extension === "ogv" || extension === "ogg") return "video/ogg"
  return file.type && file.type !== "application/octet-stream" ? file.type : ""
}

const backgrounds = [
  { id: "aurora", name: "Neon Aurora", value: "radial-gradient(ellipse at 15% 20%, rgba(124,58,237,.24), transparent 48%), radial-gradient(ellipse at 85% 75%, rgba(34,211,238,.18), transparent 46%), #090B14" },
  { id: "grid", name: "Cyber Grid", value: "linear-gradient(rgba(34,211,238,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,.07) 1px, transparent 1px), #090B14" },
  { id: "violet", name: "Violet Haze", value: "radial-gradient(ellipse at 50% 0%, rgba(168,85,247,.28), transparent 58%), #090B14" },
  { id: "carbon", name: "Carbon", value: "linear-gradient(135deg, #111827 0%, #090B14 55%, #172338 100%)" },
  { id: "matrix", name: "Matrix", value: "repeating-linear-gradient(0deg, rgba(34,197,94,.07) 0px, rgba(34,197,94,.07) 1px, transparent 1px, transparent 5px), linear-gradient(135deg, #06120D, #020806)" },
  { id: "space", name: "Deep Space", value: "radial-gradient(ellipse at 20% 15%, rgba(59,130,246,.28), transparent 42%), radial-gradient(ellipse at 80% 85%, rgba(168,85,247,.24), transparent 44%), #080B18" },
  { id: "synthwave", name: "Synthwave", value: "linear-gradient(180deg, rgba(236,72,153,.18), transparent 55%), repeating-linear-gradient(0deg, rgba(168,85,247,.08) 0px, rgba(168,85,247,.08) 1px, transparent 1px, transparent 24px), linear-gradient(135deg, #160D2B, #090B14)" },
  { id: "midnight", name: "Midnight Blue", value: "radial-gradient(ellipse at 50% 100%, rgba(14,165,233,.22), transparent 60%), linear-gradient(135deg, #071526, #090B14)" },
  { id: "crimson", name: "Crimson Pulse", value: "radial-gradient(ellipse at 15% 20%, rgba(244,63,94,.25), transparent 48%), radial-gradient(ellipse at 85% 80%, rgba(249,115,22,.18), transparent 46%), #100910" },
  { id: "emerald", name: "Emerald Matrix", value: "radial-gradient(ellipse at 50% 0%, rgba(16,185,129,.24), transparent 58%), repeating-linear-gradient(90deg, rgba(52,211,153,.045) 0px, rgba(52,211,153,.045) 1px, transparent 1px, transparent 32px), #06120F" },
  { id: "hologram", name: "Holographic", value: "radial-gradient(ellipse at 10% 15%, rgba(34,211,238,.24), transparent 42%), radial-gradient(ellipse at 90% 20%, rgba(236,72,153,.2), transparent 44%), radial-gradient(ellipse at 55% 100%, rgba(168,85,247,.25), transparent 52%), #0B0B19" },
  { id: "gold", name: "Golden Hour", value: "radial-gradient(ellipse at 80% 15%, rgba(251,191,36,.22), transparent 46%), radial-gradient(ellipse at 15% 85%, rgba(249,115,22,.18), transparent 48%), linear-gradient(135deg, #17120B, #090B14)" },
  { id: "glitchwave", name: "Glitchwave", value: "linear-gradient(115deg, transparent 0 42%, rgba(236,72,153,.12) 42% 44%, transparent 44% 58%, rgba(34,211,238,.12) 58% 60%, transparent 60%), repeating-linear-gradient(0deg, rgba(168,85,247,.055) 0px, rgba(168,85,247,.055) 1px, transparent 1px, transparent 28px), linear-gradient(135deg, #160B24, #080B18)" },
  { id: "solar", name: "Solar Flare", value: "radial-gradient(ellipse at 78% 18%, rgba(251,146,60,.3), transparent 34%), radial-gradient(ellipse at 65% 28%, rgba(239,68,68,.18), transparent 54%), linear-gradient(145deg, #1B0B12, #100B18 62%, #090B14)" },
  { id: "phantom", name: "Phantom Circuit", value: "radial-gradient(ellipse at 15% 85%, rgba(99,102,241,.22), transparent 48%), repeating-linear-gradient(90deg, rgba(129,140,248,.06) 0px, rgba(129,140,248,.06) 1px, transparent 1px, transparent 36px), repeating-linear-gradient(0deg, rgba(34,211,238,.045) 0px, rgba(34,211,238,.045) 1px, transparent 1px, transparent 36px), #080D1A" },
  { id: "abyss", name: "Abyssal", value: "radial-gradient(ellipse at 50% 110%, rgba(8,145,178,.26), transparent 56%), radial-gradient(ellipse at 10% 10%, rgba(30,64,175,.2), transparent 48%), linear-gradient(145deg, #04121B, #050914 70%)" },
] as const

function applyBackground(value: string | null) {
  if (typeof document === "undefined") return
  document.body.style.backgroundImage = value ?? ""
  document.body.style.backgroundPosition = "center"
  document.body.style.backgroundRepeat = "no-repeat"
  document.body.style.backgroundSize = "cover"
  document.body.style.backgroundAttachment = "fixed"
}

function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Image could not be read"))
    reader.onerror = () => reject(reader.error ?? new Error("Image could not be read"))
    reader.readAsDataURL(file)
  })
}

export const BrandingSettings: Component = () => {
  const [logo, setLogo] = createSignal("")
  const [background, setBackground] = createSignal("")
  const [opacity, setOpacity] = createSignal(32)
  const [mediaPreview, setMediaPreview] = createSignal("")
  const [mediaPreviewType, setMediaPreviewType] = createSignal("")
  let previewUrl: string | undefined
  const [error, setError] = createSignal("")

  onMount(() => {
    try {
      setLogo(localStorage.getItem(LOGO_KEY) ?? "")
      const savedOpacity = Number(localStorage.getItem(BACKGROUND_OPACITY_KEY) ?? "32")
      setOpacity(Number.isFinite(savedOpacity) ? Math.max(10, Math.min(80, savedOpacity)) : 32)
      const saved = localStorage.getItem(BACKGROUND_KEY) ?? ""
      setBackground(saved)
      applyBackground(saved || null)
      if (saved === "media") void loadBackgroundMedia().then((blob) => {
        if (!blob) return
        previewUrl = URL.createObjectURL(blob)
        setMediaPreview(previewUrl)
        setMediaPreviewType(blob.type)
      }).catch(() => {})
    } catch {
      setError("Custom images could not be loaded in this browser.")
    }
  })


  onCleanup(() => { if (previewUrl) URL.revokeObjectURL(previewUrl) })

  const upload = async (kind: "logo" | "background", file?: File) => {
    if (!file) return
    setError("")
    if (kind === "logo") {
      if (!detectedMediaType(file).startsWith("image/")) {
        setError("Choose an image file for your logo.")
        return
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError("Choose a logo smaller than 2 MB.")
        return
      }
      try {
        const data = await readImage(file)
        localStorage.setItem(LOGO_KEY, data)
        setLogo(data)
        window.dispatchEvent(new Event(CHANGE_EVENT))
      } catch {
        setError("The logo could not be saved. Try a smaller image.")
      }
      return
    }

    const mediaType = detectedMediaType(file)
    if (!mediaType.startsWith("image/") && !mediaType.startsWith("video/")) {
      setError("Choose an image, animated GIF, or video file.")
      return
    }
    if (file.size > MAX_BACKGROUND_BYTES) {
      setError("Choose background media smaller than 100 MB.")
      return
    }
    try {
      // Normalize generic or mismatched browser MIME types so the saved Blob
      // retains the detected type when the background is loaded on startup.
      const media = file.type === mediaType ? file : new Blob([file], { type: mediaType })
      await saveBackgroundMedia(media)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      previewUrl = URL.createObjectURL(media)
      setMediaPreview(previewUrl)
      setMediaPreviewType(mediaType)
      localStorage.setItem(BACKGROUND_KEY, "media")
      setBackground("media")
      applyBackground(null)
      window.dispatchEvent(new Event(CHANGE_EVENT))
    } catch {
      setError("The background media could not be saved. Check available browser storage.")
    }
  }

  const chooseBackground = async (value: string) => {
    try {
      await clearBackgroundMedia().catch(() => {})
      localStorage.setItem(BACKGROUND_KEY, value)
      setBackground(value)
      if (previewUrl) URL.revokeObjectURL(previewUrl)
      previewUrl = undefined
      setMediaPreview("")
      setMediaPreviewType("")
      applyBackground(value)
      window.dispatchEvent(new Event(CHANGE_EVENT))
      setError("")
    } catch {
      setError("The background could not be saved in this browser.")
    }
  }

  const clearLogo = () => {
    localStorage.removeItem(LOGO_KEY)
    setLogo("")
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  const clearBackground = async () => {
    localStorage.removeItem(BACKGROUND_KEY)
    await clearBackgroundMedia().catch(() => {})
    setBackground("")
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    previewUrl = undefined
    setMediaPreview("")
    setMediaPreviewType("")
    applyBackground(null)
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  return (
    <div class="settings-section">
      <h3 class="settings-section-title">Wicked Code branding</h3>
      <SettingsList>
        <SettingsRow title="App logo" description="Use the Wicked Code mark or upload your own image.">
          <div class="flex items-center gap-3">
            <Show when={logo()} fallback={<OpenCodeLogo class="h-8 w-8" />}>
              <img src={logo()} alt="Custom app logo preview" class="h-8 w-8 rounded object-contain" />
            </Show>
            <label class="cursor-pointer rounded-md border border-v2-border-border-base px-3 py-1.5 text-12-medium hover:bg-v2-background-bg-hover">
              Upload logo
              <input class="sr-only" type="file" accept="image/*" onChange={(event) => { const input = event.currentTarget; void upload("logo", input.files?.[0]).finally(() => { input.value = "" }) }} />
            </label>
            {logo() && <button type="button" class="text-12-medium text-v2-text-text-muted hover:text-v2-text-text-base" onClick={clearLogo}>Reset</button>}
          </div>
        </SettingsRow>
        <SettingsRow title="Background intensity" description="Adjust how strongly uploaded images, GIFs, and videos appear behind the interface.">
          <div class="flex w-full max-w-[240px] items-center gap-3">
            <input
              class="w-full accent-[var(--v2-text-text-accent)]"
              type="range"
              min="10"
              max="80"
              step="5"
              value={opacity()}
              aria-label="Background intensity"
              onInput={(event) => {
                const value = Number(event.currentTarget.value)
                setOpacity(value)
                try {
                  localStorage.setItem(BACKGROUND_OPACITY_KEY, String(value))
                  window.dispatchEvent(new Event(CHANGE_EVENT))
                } catch {
                  setError("The background intensity could not be saved.")
                }
              }}
            />
            <span class="w-10 text-right text-12-regular text-v2-text-text-muted">{opacity()}%</span>
          </div>
        </SettingsRow>
        <SettingsRow title="App background" description="Choose a built-in background, animated GIF, image, or video.">
          <div class="flex max-w-[320px] flex-wrap items-center justify-end gap-2">
            <For each={backgrounds}>
              {(item) => (
                <button
                  type="button"
                  title={item.name}
                  aria-label={item.name}
                  aria-pressed={background() === item.value}
                  class="relative flex h-8 w-10 items-center justify-center rounded-md border border-v2-border-border-base ring-offset-2 transition-[outline,transform] hover:scale-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--v2-icon-icon-accent)]"
                  style={{ "background-image": item.value, "background-size": "cover", "outline": background() === item.value ? "2px solid var(--v2-icon-icon-accent)" : "none" }}
                  onClick={() => chooseBackground(item.value)}
                >
                  <Show when={background() === item.value}>
                    <span aria-hidden="true" class="flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-[11px] font-bold text-white">✓</span>
                  </Show>
                </button>
              )}
            </For>
            <label class="cursor-pointer rounded-md border border-v2-border-border-base px-3 py-1.5 text-12-medium hover:bg-v2-background-bg-hover">
              Upload image / GIF / video
              <input class="sr-only" type="file" accept="image/*,video/*" onChange={(event) => { const input = event.currentTarget; void upload("background", input.files?.[0]).finally(() => { input.value = "" }) }} />
            </label>
            <Show when={background()}>
              <span class="w-full text-right text-11-regular text-v2-text-text-muted" aria-live="polite">
                Selected: {background() === "media" ? "Custom uploaded media" : backgrounds.find((item) => item.value === background())?.name ?? "Custom background"}
              </span>
            </Show>
            {background() === "media" && mediaPreview() && (
              <div class="flex w-full items-center gap-2">
                <Show when={mediaPreviewType().startsWith("video/")} fallback={<img src={mediaPreview()} alt="Custom background preview" class="h-12 w-20 rounded-md border border-v2-border-border-base object-cover" />}>
                  <video src={mediaPreview()} class="h-12 w-20 rounded-md border border-v2-border-border-base object-cover" muted loop autoplay playsinline />
                </Show>
                <span class="text-12-regular text-v2-text-text-muted">Custom background preview</span>
              </div>
            )}
            {background() && <button type="button" class="text-12-medium text-v2-text-text-muted hover:text-v2-text-text-base" onClick={clearBackground}>Reset</button>}
          </div>
        </SettingsRow>
      </SettingsList>
      {error() && <p role="alert" class="mt-2 text-12-regular text-v2-text-text-muted">{error()}</p>}
      <p class="mt-2 text-11-regular text-v2-text-text-muted">Logos are limited to 2 MB. Background images, animated GIFs, and videos are saved in this browser (up to 100 MB); they do not automatically sync to other devices. MP4 and WebM are recommended for video backgrounds. Playback depends on the browser and video codec.</p>
    </div>
  )
}
