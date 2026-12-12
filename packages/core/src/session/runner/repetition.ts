export * as SessionRepetition from "./repetition.js"

/**
 * Detects a repeated suffix in generated text. The bounded scan keeps this cheap for long
 * responses and ignores punctuation-only separators and formatting.
 */
export function looping(text: string): string | undefined {
  const tail = Array.from(text).slice(-2400)
  const length = tail.length
  for (let size = 12; size <= 600; size++) {
    const repetitions = size < 40 ? 6 : size < 120 ? 4 : 3
    if (size * repetitions > length) break
    const block = tail.slice(length - size)
    let same = true
    for (let repeat = 1; repeat < repetitions && same; repeat++) {
      const offset = length - (repeat + 1) * size
      for (let index = 0; index < size; index++) {
        if (tail[offset + index] !== block[index]) {
          same = false
          break
        }
      }
    }
    if (!same) continue
    const meaningful = block.filter((char) => /[\\p{L}\\p{N}]/u.test(char)).length
    if (meaningful >= Math.floor(size / 3)) return block.join("")
  }
  return undefined
}

/** Remove repeated copies while retaining the first occurrence and a nearby sentence boundary. */
export function cutLoop(text: string, block: string): string {
  let output = text
  while (
    output.length >= block.length * 2 &&
    output.endsWith(block) &&
    output.slice(0, -block.length).endsWith(block)
  ) {
    output = output.slice(0, -block.length)
  }
  const start = Math.max(0, output.length - block.length)
  const tail = output.slice(start)
  const boundary = Math.max(tail.lastIndexOf("\\n"), tail.lastIndexOf("."), tail.lastIndexOf("!"), tail.lastIndexOf("?"))
  return boundary < 0 ? output : output.slice(0, start + boundary + 1)
}

/** Preserve a single copy of a detected loop; leave normal text untouched. */
export function trimRepeatedOutput(text: string): string {
  const block = looping(text)
  return block ? cutLoop(text, block) : text
}
