import { createSignal, onCleanup, onMount, Show } from "solid-js"

const LOGO_KEY = "wicked-code.custom-logo"
const CHANGE_EVENT = "wicked-code-branding-change"

export function OpenCodeLogo(props: { class?: string }) {
  const [customLogo, setCustomLogo] = createSignal("")

  onMount(() => {
    const load = () => {
      let value = ""
      try {
        value = localStorage.getItem(LOGO_KEY) ?? ""
      } catch {
        value = ""
      }
      setCustomLogo(value)
      const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
      if (icon) {
        icon.dataset.wickedOriginalHref ??= icon.href
        icon.href = value || icon.dataset.wickedOriginalHref || icon.href
      }
      const touchIcon = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
      if (touchIcon) {
        touchIcon.dataset.wickedOriginalHref ??= touchIcon.href
        touchIcon.href = value || touchIcon.dataset.wickedOriginalHref || touchIcon.href
      }
    }
    load()
    window.addEventListener(CHANGE_EVENT, load)
    onCleanup(() => window.removeEventListener(CHANGE_EVENT, load))
  })

  return (
    <Show
      when={customLogo()}
      fallback={
        <svg
          data-component="wicked-code-logo"
          aria-hidden="true"
          class={props.class}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M3 5L7.2 19H10.1L12 12.7L13.9 19H16.8L21 5H17.5L15.3 13.2L13 5H11L8.7 13.2L6.5 5H3Z"
            fill="currentColor"
          />
          <path d="M18.5 2.5L16.8 6.2L20.5 5.8L18.5 2.5Z" fill="#22D3EE" />
        </svg>
      }
    >
      <img data-component="wicked-code-logo" aria-hidden="true" class={props.class} src={customLogo()} alt="" />
    </Show>
  )
}
