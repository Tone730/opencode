import { AnthropicMessages } from "../protocols/anthropic-messages.js"
import { Provider } from "../provider.js"

/**
 * DeepSeek's Anthropic Messages-compatible endpoint. This is a separate transport from
 * the standard OpenAI-compatible DeepSeek provider, matching clients that use
 * https://api.deepseek.com/anthropic/v1/messages.
 */
export const deepseekAnthropic = (
  settings: Provider.Settings<AnthropicMessages.NativeOptionsInput> & Provider.AuthTokenSettings = {},
) =>
  Provider.make({
    id: "deepseek-anthropic",
    name: "DeepSeek (Anthropic API)",
    baseURL: "https://api.deepseek.com/anthropic",
    auth: Provider.apiKey("DEEPSEEK_API_KEY", { header: "x-api-key", authToken: true }),
    apis: { language: AnthropicMessages.api.with<AnthropicMessages.NativeOptionsInput>({}) },
  })(settings)

export type Settings = Provider.SettingsOf<typeof deepseekAnthropic>

export const model = Provider.entrypoint(deepseekAnthropic)

export * as DeepSeekAnthropic from "./deepseek-anthropic.js"
