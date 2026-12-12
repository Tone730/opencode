import { describe, expect, test } from "bun:test"
import { exportTrainingJsonl, sessionToTrainingRecord } from "./export-training-dataset"

describe("sessionToTrainingRecord", () => {
  test("keeps user and assistant text while excluding tools and reasoning", () => {
    const result = sessionToTrainingRecord({
      messages: [
        { type: "user", text: "Fix this bug", files: [{ name: "secret.txt" }] },
        { type: "assistant", content: [{ type: "reasoning", text: "private reasoning" }, { type: "tool", name: "read" }] },
        { type: "assistant", content: [{ type: "text", text: "I fixed it." }] },
        { type: "user", text: "Explain the change." },
        { type: "assistant", content: [{ type: "text", text: "The guard now handles empty input." }] },
      ],
    })

    expect(result).toEqual({
      messages: [
        { role: "user", content: "Fix this bug" },
        { role: "assistant", content: "I fixed it." },
        { role: "user", content: "Explain the change." },
        { role: "assistant", content: "The guard now handles empty input." },
      ],
    })
  })

  test("merges adjacent text messages of the same role", () => {
    expect(sessionToTrainingRecord({
      messages: [
        { type: "user", text: "First" },
        { type: "user", text: "Second" },
        { type: "assistant", content: [{ type: "text", text: "Answer" }] },
      ],
    })?.messages[0]?.content).toBe("First\n\nSecond")
  })

  test("returns no record for incomplete or non-text sessions", () => {
    expect(sessionToTrainingRecord({ messages: [{ type: "user", text: "Only a prompt" }] })).toBeUndefined()
    expect(sessionToTrainingRecord({ messages: [{ type: "assistant", content: [{ type: "reasoning", text: "hidden" }] }] })).toBeUndefined()
  })

  test("rejects malformed exports and emits one JSONL record", () => {
    expect(() => sessionToTrainingRecord({})).toThrow("messages array")
    const output = exportTrainingJsonl({
      messages: [
        { type: "user", text: "Hi" },
        { type: "assistant", content: [{ type: "text", text: "Hello" }] },
      ],
    })
    expect(output.endsWith("\n")).toBe(true)
    expect(JSON.parse(output)).toEqual({ messages: [{ role: "user", content: "Hi" }, { role: "assistant", content: "Hello" }] })
  })
})
