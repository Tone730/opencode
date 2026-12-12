import { describe, expect, test } from "bun:test"
import { SessionRepetition } from "@opencode/core/session/runner/repetition"

describe("SessionRepetition", () => {
  test("detects repeated meaningful suffixes", () => {
    const block = "This sentence keeps repeating"
    expect(SessionRepetition.looping(`${block} ${block} ${block}`)).toBe(block)
  })

  test("does not classify punctuation-only separators as a loop", () => {
    expect(SessionRepetition.looping("----------------------------".repeat(8))).toBeUndefined()
  })

  test("keeps normal prose unchanged", () => {
    const text = "A normal answer with several different sentences."
    expect(SessionRepetition.trimRepeatedOutput(text)).toBe(text)
  })

  test("reduces a repeated suffix to one copy", () => {
    const block = "This sentence keeps repeating."
    const text = `Useful introduction. ${block} ${block} ${block}`
    expect(SessionRepetition.trimRepeatedOutput(text)).toBe(`Useful introduction. ${block}`)
  })

  test("supports unicode text", () => {
    const block = "La respuesta se repite aquí"
    expect(SessionRepetition.looping(`${block} ${block} ${block}`)).toBe(block)
  })
})
