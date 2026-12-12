import { describe, expect, test } from "bun:test"
import path from "node:path"
import { knowledgePath, upsertKnowledge } from "../../src/plugin/home-memory"

describe("home memory knowledge", () => {
  test("isolates project memories and shares personal memories", () => {
    const root = path.resolve("/data/files")
    const first = knowledgePath(root, "/work/alpha", "project")
    const second = knowledgePath(root, "/work/beta", "project")
    const personalA = knowledgePath(root, "/work/alpha", "personal")
    const personalB = knowledgePath(root, "/work/beta", "personal")

    expect(first).not.toBe(second)
    expect(personalA).toBe(personalB)
    expect(first).toContain(path.join("memory", "projects"))
    expect(personalA).toBe(path.join(root, "memory", "knowledge.json"))
  })

  test("adds an entry and updates a matching instruction without duplicating it", () => {
    const first = upsertKnowledge([], {
      instruction: "Preferred test command",
      response: "bun test",
      category: "commands",
    }, "2026-01-01T00:00:00.000Z")

    const updated = upsertKnowledge(first, {
      instruction: " preferred test command ",
      response: "bun run test:unit",
      category: "commands",
    }, "2026-01-02T00:00:00.000Z")

    expect(first).toHaveLength(1)
    expect(updated).toHaveLength(1)
    expect(updated[0]?.id).toBe(first[0]?.id)
    expect(updated[0]?.created).toBe("2026-01-01T00:00:00.000Z")
    expect(updated[0]?.response).toBe("bun run test:unit")
  })

  test("keeps similarly worded entries in different categories separate", () => {
    const first = upsertKnowledge([], {
      instruction: "Use dark mode",
      response: "For the app UI",
      category: "design",
    })
    const second = upsertKnowledge(first, {
      instruction: "Use dark mode",
      response: "For generated screenshots",
      category: "testing",
    })

    expect(second).toHaveLength(2)
  })

  test("bounds stored knowledge to the newest 1000 entries", () => {
    const entries = Array.from({ length: 1_000 }, (_, index) => ({
      id: String(index),
      instruction: "rule " + index,
      response: "value " + index,
      category: "general",
      created: "2026-01-01T00:00:00.000Z",
    }))
    const next = upsertKnowledge(entries, {
      instruction: "newest rule",
      response: "newest value",
      category: "general",
    })

    expect(next).toHaveLength(1_000)
    expect(next.at(-1)?.instruction).toBe("newest rule")
    expect(next[0]?.id).toBe("1")
  })
})
