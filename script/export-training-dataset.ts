import fs from "node:fs/promises"
import path from "node:path"

export type TrainingMessage = {
  role: "user" | "assistant"
  content: string
}

export type TrainingRecord = {
  messages: TrainingMessage[]
}

/**
 * Convert a native Wicked Code/OpenCode session export into a conservative
 * chat fine-tuning record. Tool calls, tool results, reasoning, metadata,
 * attachments, and non-text message types are intentionally excluded.
 */
export function sessionToTrainingRecord(input: unknown): TrainingRecord | undefined {
  if (!input || typeof input !== "object" || !Array.isArray((input as { messages?: unknown }).messages)) {
    throw new Error("Input must be a session export with a messages array.")
  }

  const messages: TrainingMessage[] = []
  for (const item of (input as { messages: unknown[] }).messages) {
    if (!item || typeof item !== "object") continue
    const message = item as { type?: unknown; text?: unknown; content?: unknown }

    if (message.type === "user" && typeof message.text === "string") {
      const content = message.text.trim()
      if (!content) continue
      const previous = messages.at(-1)
      if (previous?.role === "user") previous.content += "\n\n" + content
      else messages.push({ role: "user", content })
      continue
    }

    if (message.type !== "assistant" || !Array.isArray(message.content)) continue
    const content = message.content
      .filter((part): part is { type: "text"; text: string } =>
        !!part && typeof part === "object" &&
        (part as { type?: unknown }).type === "text" &&
        typeof (part as { text?: unknown }).text === "string",
      )
      .map((part) => part.text.trim())
      .filter(Boolean)
      .join("\n")
      .trim()
    if (!content) continue

    const previous = messages.at(-1)
    if (previous?.role === "assistant") previous.content += "\n\n" + content
    else messages.push({ role: "assistant", content })
  }

  if (!messages.some((message) => message.role === "user") || !messages.some((message) => message.role === "assistant")) {
    return undefined
  }

  return { messages }
}

export function exportTrainingJsonl(input: unknown): string {
  const record = sessionToTrainingRecord(input)
  return record ? JSON.stringify(record) + "\n" : ""
}

async function main() {
  const [, , inputPath, outputPath] = process.argv
  if (!inputPath || inputPath === "--help" || inputPath === "-h") {
    console.log("Usage: bun run export:training <session-export.json> [output.jsonl]")
    console.log("Exports text-only user/assistant turns; tool calls, reasoning, and attachments are omitted.")
    process.exitCode = inputPath ? 0 : 2
    return
  }

  const source = path.resolve(inputPath)
  const destination = path.resolve(outputPath ?? source.replace(/\.json$/i, "") + ".training.jsonl")
  const parsed: unknown = JSON.parse(await fs.readFile(source, "utf8"))
  const jsonl = exportTrainingJsonl(parsed)
  if (!jsonl) throw new Error("No complete text-only user/assistant conversation was found.")
  await fs.writeFile(destination, jsonl, "utf8")
  console.log(`Wrote training data to ${destination}`)
  console.log("Review the dataset for secrets and private content before using it for training.")
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  })
}
