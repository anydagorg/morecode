/**
 * `morecode://app/…` is the server's `/…`. The token is added here, so the page never has it, and
 * the page's origin stays the same when a restarted server has another port.
 */
import { isApp } from "./links.ts";
import { type ServerInfo, serverUrl } from "./server.ts";

/** Headers of the page's request that are about its own origin or connection, not the server's. */
const DROPPED = [
  "authorization",
  "connection",
  "content-length",
  "cookie",
  "host",
  "origin",
  "referer",
];

function refusal(status: number, code: string, message: string): Response {
  return Response.json({ code, message }, { status });
}

const unreachable = (status: number) =>
  refusal(status, "server_unreachable", "MoreCode is reconnecting to its server.");

export async function proxy(
  request: Request,
  server: ServerInfo | null,
  onUnreachable: () => void = () => {},
  send: typeof fetch = fetch,
): Promise<Response> {
  if (!isApp(request.url)) return refusal(404, "not_found", "there is no such address");
  if (!server) return unreachable(503);
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  for (const name of DROPPED) headers.delete(name);
  headers.set("authorization", `Bearer ${server.token}`);
  const body = ["GET", "HEAD"].includes(request.method) ? null : await request.arrayBuffer();
  try {
    // Joined as text: a path that starts `//` must stay a path on this server.
    return await send(serverUrl(server) + url.pathname + url.search, {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      signal: request.signal,
    });
  } catch (error) {
    if (request.signal.aborted) throw error;
    onUnreachable();
    return unreachable(502);
  }
}
