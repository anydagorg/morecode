import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { createSseParser, readEvents, type ServerEvent } from "./sse";

function parse(chunks: readonly string[]): ServerEvent[] {
  const events: ServerEvent[] = [];
  const parser = createSseParser((event) => events.push(event));
  for (const chunk of chunks) parser.push(chunk);
  return events;
}

/** A response whose body arrives as these byte chunks, and stays open if asked. */
function stream(chunks: readonly Uint8Array[], open = false) {
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      if (!open) controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });
  return { response: new Response(body), cancelled: () => cancelled };
}

const bytes = (text: string) => new TextEncoder().encode(text);

function split<T extends { slice(from: number, to?: number): T; length: number }>(
  whole: T,
  at: readonly number[],
): T[] {
  const cuts = [0, ...at.map((n) => n % (whole.length + 1)).sort((a, b) => a - b), whole.length];
  return cuts.slice(1).map((end, i) => whole.slice(cuts[i] ?? 0, end));
}

const cuts = fc.array(fc.nat(), { maxLength: 8 });

describe("the parser", () => {
  test("reads fields, comments, multi-line data and every line ending", () => {
    const text =
      ': ping\r\nevent: case\r\nid: 7\r\ndata: {"n":1}\r\n\r\n' +
      "data:a\rdata:  b\r\rretry: 5\nunknown\n\ndata\n\n";
    expect(parse([text])).toEqual([
      { event: "case", data: '{"n":1}', id: "7" },
      { event: "message", data: "a\n b", id: "7" },
      { event: "message", data: "", id: "7" },
    ]);
  });

  test("drops an event the server never finished", () => {
    expect(parse(["data: 1\n\ndata: 2\n"]).map((e) => e.data)).toEqual(["1"]);
  });

  test("gives the same events however the text is cut", () => {
    const piece = fc.constantFrom("data: x", "data:", "event: case", "id: 1", ": c", "é", "");
    const end = fc.constantFrom("\n", "\r\n", "\r");
    const text = fc
      .array(fc.tuple(piece, end), { maxLength: 20 })
      .map((lines) => lines.map((line) => line.join("")).join(""));
    fc.assert(
      fc.property(text, cuts, (whole, at) => {
        expect(parse(split(whole, at))).toEqual(parse([whole]));
      }),
    );
  });
});

describe("a stream", () => {
  test("survives a cut inside a character", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: "grapheme" }), cuts, async (value, at) => {
        const data = JSON.stringify(value);
        const events: ServerEvent[] = [];
        const chunks = split(bytes(`data: ${data}\n\n`), at);
        await readEvents(stream(chunks).response, (event) => events.push(event));
        expect(events.map((e) => e.data)).toEqual([data]);
      }),
      { numRuns: 50 },
    );
  });

  test("delivers nothing after the consumer aborts, and closes", async () => {
    const source = stream([bytes("data: 1\n\ndata: 2\n\n")], true);
    const controller = new AbortController();
    const seen: string[] = [];
    await readEvents(
      source.response,
      (event) => {
        seen.push(event.data);
        controller.abort();
      },
      controller.signal,
    );
    expect(seen).toEqual(["1"]);
    expect(source.cancelled()).toBe(true);
  });

  test("ends when aborted while waiting", async () => {
    const source = stream([], true);
    const controller = new AbortController();
    const reading = readEvents(source.response, () => {}, controller.signal);
    controller.abort();
    await reading;
    expect(source.cancelled()).toBe(true);
  });

  test("closes when the consumer throws", async () => {
    const source = stream([bytes("data: 1\n\n")], true);
    const reading = readEvents(source.response, () => {
      throw new Error("bad event");
    });
    await expect(reading).rejects.toThrow("bad event");
    expect(source.cancelled()).toBe(true);
  });
});
