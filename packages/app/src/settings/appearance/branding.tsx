import { Component, For, onCleanup, onMount, createSignal } from "solid-js"
import { SettingsRow } from "@/settings/row"
import { SettingsList } from "@/settings/list"

const LOGO_KEY = "wicked-code.custom-logo"
const BACKGROUND_KEY = "wicked-code.custom-background"
const CHANGE_EVENT = "wicked-code-branding-change"
const MAX_IMAGE_BYTES = 2 * 1024 * 1024

const backgrounds = [
  { id: "aurora", name: "Neon Aurora", value: "radial-gradient(ellipse at 15% 20%, rgba(124,58,237,.24), transparent 48%), radial-gradient(ellipse at 85% 75%, rgba(34,211,238,.18), transparent 46%), #090B14" },
  { id: "grid", name: "Cyber Grid", value: "linear-gradient(rgba(34,211,238,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,.07) 1px, transparent 1px), #090B14" },
  { id: "violet", name: "Violet Haze", value: "radial-gradient(ellipse at 50% 0%, rgba(168,85,247,.28), transparent 58%), #090B14" },
  { id: "carbon", name: "Carbon", value: "linear-gradient(135deg, #111827 0%, #090B14 55%, #172338 100%)" },
] as const

function applyBackground(value: string | null) {
  if (typeof document === "undefined") return
  document.body.style.backgroundImage = value ?? ""
  document.body.style.backgroundPosition = "center"
  document.body.style.backgroundRepeat = "no-repeat"
  document.body.style.backgroundSize = value?.startsWith("data:image/") ? "cover" : "cover"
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
  const [error, setError] = createSignal("")

  onMount(() => {
    try {
      setLogo(localStorage.getItem(LOGO_KEY) ?? "")
      const saved = localStorage.getItem(BACKGROUND_KEY) ?? ""
      setBackground(saved)
      applyBackground(saved || null)
    } catch {
      setError("Custom images could not be loaded in this browser.")
    }
  })

  onCleanup(() => {
    // Keep the selected background applied when the user leaves Settings.
  })

  const upload = async (kind: "logo" | "background", file?: File) => {
    if (!file) return
    setError("")
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file.")
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Choose an image smaller than 2 MB.")
      return
    }
    try {
      const data = await readImage(file)
      if (kind === "logo") {
        localStorage.setItem(LOGO_KEY, data)
        setLogo(data)
      } else {
        localStorage.setItem(BACKGROUND_KEY, data)
        setBackground(data)
        applyBackground(data)
      }
      window.dispatchEvent(new Event(CHANGE_EVENT))
    } catch {
      setError("The image could not be saved. Try a smaller file.")
    }
  }

  const chooseBackground = (value: string) => {
    try {
      localStorage.setItem(BACKGROUND_KEY, value)
      setBackground(value)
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

  const clearBackground = () => {
    localStorage.removeItem(BACKGROUND_KEY)
    setBackground("")
    applyBackground(null)
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  return (
    <div class="settings-section">
      <h3 class="settings-section-title">Wicked Code branding</h3>
      <SettingsList>
        <SettingsRow title="App logo" description="Use the Wicked Code mark or upload your own image.">
          <div class="flex items-center gap-3">
            {logo() && <img src={logo()} alt="Custom app logo preview" class="h-8 w-8 rounded object-contain" />}
            <label class="cursor-pointer rounded-md border border-v2-border-border-base px-3 py-1.5 text-12-medium hover:bg-v2-background-bg-hover">
              Upload logo
              <input class="sr-only" type="file" accept="image/*" onChange={(event) => void upload("logo", event.currentTarget.files?.[0])} />
            </label>
            {logo() && <button type="button" class="text-12-medium text-v2-text-text-muted hover:text-v2-text-text-base" onClick={clearLogo}>Reset</button>}
          </div>
        </SettingsRow>
        <SettingsRow title="App background" description="Choose a built-in background or upload your own.">
          <div class="flex max-w-[320px] flex-wrap items-center justify-end gap-2">
            <For each={backgrounds}>
              {(item) => (
                <button
                  type="button"
                  title={item.name}
                  aria-label={item.name}
                  aria-pressed={background() === item.value}
                  class="h-8 w-10 rounded-md border border-v2-border-border-base ring-offset-2"
                  style={{ "background-image": item.value, "background-size": "cover", "outline": background() === item.value ? "2px solid var(--v2-icon-icon-accent)" : "none" }}
                  onClick={() => chooseBackground(item.value)}
                />
              )}
            </For>
            <label class="cursor-pointer rounded-md border border-v2-border-border-base px-3 py-1.5 text-12-medium hover:bg-v2-background-bg-hover">
              Upload image
              <input class="sr-only" type="file" accept="image/*" onChange={(event) => void upload("background", event.currentTarget.files?.[0])} />
            </label>
            {background() && <button type="button" class="text-12-medium text-v2-text-text-muted hover:text-v2-text-text-base" onClick={clearBackground}>Reset</button>}
          </div>
        </SettingsRow>
      </SettingsList>
      {error() && <p role="alert" class="mt-2 text-12-regular text-v2-text-text-muted">{error()}</p>}
      <p class="mt-2 text-11-regular text-v2-text-text-muted">Images are saved locally in this browser and are limited to 2 MB each.</p>
    </div>
  )
}
