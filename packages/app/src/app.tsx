import "@/index.css"
import { VoiceProvider } from "@/voice/context"
import { VoiceOverlay } from "@/voice/composer"
import { DialogProvider } from "@opencode/ui/context/dialog"
import { FileComponentProvider } from "@opencode/ui/context/file"
import { installFocusRescue } from "@opencode/ui/context/focus-rescue"
import { Font } from "@opencode/ui/font"
import { ThemeProvider } from "@opencode/ui/theme/context"
import { MetaProvider, Title } from "@solidjs/meta"
import { type BaseRouterProps, Router } from "@solidjs/router"
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query"
import {
  type Component,
  createRenderEffect,
  ErrorBoundary,
  type JSX,
  onCleanup,
  onMount,
  type ParentProps,
} from "solid-js"
import { Dynamic } from "solid-js/web"
import { CommandProvider } from "@/shell/commands/command"
import { DesktopCommands } from "@/shell/commands/desktop"
import { KeySequenceHint } from "@/shell/commands/key-sequence"
import { ProjectIconsProvider } from "@/shell/layout/project-icons"
import { GlobalProvider } from "@/runtime/server/runtime"
import { SessionTitleRegeneratorProvider } from "@/session/commands/regenerate-title"
import { LanguageProvider, UiI18nBridge, type Locale } from "@/runtime/i18n/language"
import { ServerConnection, ServersProvider } from "@/runtime/server/registry"
import { SettingsProvider } from "@/settings/model"
import { TabsProvider } from "@/shell/tabs/tabs"
import { ErrorPage } from "@/shell/errors/error"
import { AppRoutes, File, preloadRoute } from "@/shell/routes/routes"
import { PluginRoot } from "@/runtime/plugin/root"
import { baseRouter } from "@/runtime/platform/base-path-router"
import { loadBackgroundMedia } from "@/settings/appearance/background"

export { preloadRoute }

function QueryProvider(props: ParentProps) {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnReconnect: false,
        refetchOnWindowFocus: false,
        refetchOnMount: false,
      },
    },
  })

  return <QueryClientProvider client={client}>{props.children}</QueryClientProvider>
}

const WICKED_BACKGROUND_KEY = "wicked-code.custom-background"
const WICKED_BRANDING_EVENT = "wicked-code-branding-change"
const WICKED_BACKGROUND_OPACITY_KEY = "wicked-code.background-opacity"

let wickedBackgroundUrl: string | undefined
let wickedBackgroundRevision = 0

function setWickedShellTransparency(enabled: boolean) {
  const root = document.getElementById("root")
  for (const element of [document.documentElement, document.body, root]) {
    if (!element) continue
    element.style.backgroundColor = enabled ? "transparent" : ""
  }
  if (root) {
    root.style.position = enabled ? "relative" : ""
    root.style.zIndex = enabled ? "1" : ""
  }
}

function removeWickedBackgroundMedia() {
  document.getElementById("wicked-code-background-media")?.remove()
  if (wickedBackgroundUrl) URL.revokeObjectURL(wickedBackgroundUrl)
  wickedBackgroundUrl = undefined
}

function applyWickedBackgroundFallback() {
  const fallback =
    "radial-gradient(ellipse at 20% 20%, rgba(124,58,237,.22), transparent 48%), linear-gradient(135deg, #090B14, #101827)"
  document.body.style.backgroundImage = fallback
  document.documentElement.style.backgroundImage = fallback
  setWickedShellTransparency(true)
}

async function applyWickedBackground() {
  if (typeof document === "undefined") return
  const revision = ++wickedBackgroundRevision
  let value = ""
  try {
    value = localStorage.getItem(WICKED_BACKGROUND_KEY) ?? ""
  } catch {}

  removeWickedBackgroundMedia()
  if (value === "media") {
    document.body.style.backgroundImage = "none"
    document.documentElement.style.backgroundImage = "none"
    try {
      const blob = await loadBackgroundMedia()
      if (revision !== wickedBackgroundRevision) return
      if (!blob) {
        applyWickedBackgroundFallback()
        return
      }
      const url = URL.createObjectURL(blob)
      wickedBackgroundUrl = url
      const media = document.createElement(blob.type.startsWith("video/") ? "video" : "img")
      media.id = "wicked-code-background-media"
      media.setAttribute("aria-hidden", "true")
      let opacity = 32
      try {
        const savedOpacity = Number(localStorage.getItem(WICKED_BACKGROUND_OPACITY_KEY) ?? "32")
        if (Number.isFinite(savedOpacity)) opacity = Math.max(10, Math.min(80, savedOpacity))
      } catch {}
      Object.assign(media.style, {
        position: "fixed",
        inset: "0",
        width: "100%",
        height: "100%",
        objectFit: "cover",
        pointerEvents: "none",
        zIndex: "0",
        opacity: String(opacity / 100),
      })
      if (media instanceof HTMLVideoElement) {
        media.src = url
        media.autoplay = true
        media.muted = true
        media.loop = true
        media.playsInline = true
        media.setAttribute("playsinline", "")
        media.preload = "metadata"
      } else {
        ;(media as HTMLImageElement).src = url
      }
      media.addEventListener("error", () => {
        if (revision !== wickedBackgroundRevision) return
        removeWickedBackgroundMedia()
        applyWickedBackgroundFallback()
      }, { once: true })
      document.body.prepend(media)
      setWickedShellTransparency(true)
      if (media instanceof HTMLVideoElement) void media.play().catch(() => {})
      return
    } catch {
      if (revision === wickedBackgroundRevision) applyWickedBackgroundFallback()
      return
    }
  }

  setWickedShellTransparency(!!value)
  document.body.style.backgroundImage = value
  document.body.style.backgroundPosition = "center"
  document.body.style.backgroundRepeat = "no-repeat"
  document.body.style.backgroundSize = "cover"
  document.body.style.backgroundAttachment = "fixed"
  document.documentElement.style.backgroundImage = value
  document.documentElement.style.backgroundPosition = "center"
  document.documentElement.style.backgroundRepeat = "no-repeat"
  document.documentElement.style.backgroundSize = "cover"
  document.documentElement.style.backgroundAttachment = "fixed"
}
function BodyTypography() {
  createRenderEffect(() => {
    if (typeof document === "undefined") return
    document.body.classList.remove("text-12-regular")
    document.body.classList.add("font-(family-name:--font-family-text)", "text-[13px]", "font-[440]")
  })

  onMount(() => {
    applyWickedBackground()
    window.addEventListener(WICKED_BRANDING_EVENT, applyWickedBackground)
    onCleanup(() => window.removeEventListener(WICKED_BRANDING_EVENT, applyWickedBackground))
  })

  return null
}

// Prod crashes reach Sentry only when someone clicks Report; other channels send them as they happen.
// Builds that set no channel, such as the web app's, count as prod.
const CAPTURES_CRASHES = ["local", "dev", "beta"].includes(import.meta.env.VITE_OPENCODE_CHANNEL ?? "")

export function AppBaseProviders(
  props: ParentProps<{
    locale?: Locale
    onNativeTranslations?: Parameters<typeof LanguageProvider>[0]["onNativeTranslations"]
    onThemeApplied?: (mode: "light" | "dark", scheme: "system" | "light" | "dark") => void
  }>,
) {
  onMount(() => onCleanup(installFocusRescue()))

  return (
    <MetaProvider>
      <Title>Wicked Code</Title>
      <Font />
      <ThemeProvider onThemeApplied={(mode, scheme) => props.onThemeApplied?.(mode, scheme)}>
        <LanguageProvider locale={props.locale} onNativeTranslations={props.onNativeTranslations}>
          <UiI18nBridge>
            <ErrorBoundary
              fallback={(error) => {
                if (CAPTURES_CRASHES)
                  void import("@sentry/solid").then(({ captureException }) => captureException(error))

                return <ErrorPage error={error} />
              }}
            >
              <QueryProvider>
                <DialogProvider>
                  <PluginRoot>
                    <FileComponentProvider component={File}>{props.children}</FileComponentProvider>
                  </PluginRoot>
                </DialogProvider>
              </QueryProvider>
            </ErrorBoundary>
          </UiI18nBridge>
        </LanguageProvider>
      </ThemeProvider>
    </MetaProvider>
  )
}

export function AppInterface(props: {
  children?: JSX.Element
  canonicalLocalServer?: ServerConnection.Key
  servers?: Array<ServerConnection.Any>
  router?: Component<BaseRouterProps>
}) {
  // The visual layout lives in the router root so it remains mounted across
  // route changes. Draft and session routes override only their server-bound data
  // providers beneath it.
  const Root = (rootProps: ParentProps) => (
    <TabsProvider>
      <GlobalProvider>
        <SessionTitleRegeneratorProvider>
          <ProjectIconsProvider>
            <BodyTypography />
            <CommandProvider>
              <DesktopCommands />
              <VoiceProvider>
                {props.children}
                {rootProps.children}
                <VoiceOverlay />
              </VoiceProvider>
              <KeySequenceHint />
            </CommandProvider>
          </ProjectIconsProvider>
        </SessionTitleRegeneratorProvider>
      </GlobalProvider>
    </TabsProvider>
  )

  return (
    <ServersProvider canonicalLocalServer={props.canonicalLocalServer} servers={props.servers}>
      <SettingsProvider>
        <Dynamic component={props.router ?? baseRouter ?? Router} root={Root}>
          <AppRoutes />
        </Dynamic>
      </SettingsProvider>
    </ServersProvider>
  )
}
