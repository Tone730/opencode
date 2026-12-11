import { Badge } from "@opencode/ui/badge"
import { Button } from "@opencode/ui/button"
import { Icon } from "@opencode/ui/icon"
import { For } from "solid-js"
import { showToast } from "@/shell/notifications/toast"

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
    title: "Less-restrictive community fine-tunes",
    description:
      "Open model families focused on code generation, repository work, debugging, and tool-using workflows. These are not necessarily uncensored.",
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

export function LocalModelCatalog() {
  const copy = async (id: string) => {
    const command = `ollama run ${id}`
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
        Run a model through Ollama. The run command automatically downloads a model if it is missing, then starts it locally. Exit the model when ready; installed models are discovered by Wicked Code automatically.
      </p>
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
                    <Button size="normal" variant="ghost-muted" onClick={() => void copy(model.id)}>
                      <Icon name="copy" />
                      Copy run command
                    </Button>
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
