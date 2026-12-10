/*
 * Server-sent events over `fetch`, not `EventSource`: the same `fetch` the API client uses, so the
 * mock server serves streams too, and it works on Electron's `morecode://` scheme.
 */

export interface ServerEvent {
  /** The `event:` field, `message` when the server sent none. */
  readonly event: string;
  readonly data: string;
  /** The last `id:` seen on the stream. */
  readonly id: string;
}

/** The parser of the HTML standard's event stream, fed text in chunks of any size. */
export function createSseParser(onEvent: (event: ServerEvent) => void) {
  let line = "";
  let event = "";
  let data: string[] = [];
  let id = "";
  let afterCr = false;

  const endLine = () => {
    if (line === "") {
      if (data.length > 0) onEvent({ event: event || "message", data: data.join("\n"), id });
      event = "";
      data = [];
      return;
    }
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data") data.push(value);
    else if (field === "id" && !value.includes("\0")) id = value;
    line = "";
  };

  return {
    push(chunk: string): void {
      for (const char of chunk) {
        const secondHalfOfCrLf = afterCr && char === "\n";
        afterCr = char === "\r";
        if (secondHalfOfCrLf) continue;
        if (char === "\r" || char === "\n") endLine();
        else line += char;
      }
    },
  };
}

/**
 * Hands each event of the response to `onEvent` until the server closes the stream or `signal`
 * aborts; both resolve. A broken connection rejects. An event the server never finished is dropped.
 */
export async function readEvents(
  response: Response,
  onEvent: (event: ServerEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (!response.body) return;
  const reader = response.body.getReader();
  const cancel = () => void reader.cancel().catch(() => {});
  signal?.addEventListener("abort", cancel);
  const parser = createSseParser((event) => {
    if (!signal?.aborted) onEvent(event);
  });
  const decoder = new TextDecoder();
  try {
    while (!signal?.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.push(decoder.decode(value, { stream: true }));
    }
  } catch (error) {
    if (!signal?.aborted) throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
    cancel();
  }
}
