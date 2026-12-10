import createClient, { type Client } from "openapi-fetch";
import type { components, paths } from "./schema";
import { readEvents, type ServerEvent } from "./sse";

export type Schemas = components["schemas"];
export type Fetch = (request: Request) => Promise<Response>;

/** What the server answers when it refuses or fails: a code and a message for a person. */
export class ApiError extends Error {
  override name = "ApiError";
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function apiError(status: number, body: unknown): ApiError {
  const { code, message } = (body ?? {}) as { code?: unknown; message?: unknown };
  return new ApiError(
    status,
    typeof code === "string" ? code : "http_error",
    typeof message === "string" ? message : `The server answered ${status}`,
  );
}

/** `unwrap(await api.client.GET(…))`: the data, or an `ApiError`. */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (!result.response.ok) throw apiError(result.response.status, result.error);
  return result.data as T;
}

export interface Api {
  /** Typed from `docs/api/openapi.json`. */
  readonly client: Client<paths>;
  /**
   * Follows an event stream until the server closes it or `signal` aborts. `method` is `POST` for
   * a route that starts what it streams.
   */
  readonly events: (
    path: `/api/${string}`,
    onEvent: (event: ServerEvent) => void,
    signal?: AbortSignal,
    method?: "GET" | "POST",
  ) => Promise<void>;
}

export interface ApiOptions {
  /** Defaults to where the page came from: the server, or Electron's `morecode://`. */
  readonly baseUrl?: string;
  readonly fetch?: Fetch;
}

export function createApi({
  baseUrl = new URL("/", window.location.href).href,
  fetch = (request) => globalThis.fetch(request),
}: ApiOptions = {}): Api {
  const root = baseUrl.replace(/\/$/, "");
  return {
    client: createClient<paths>({ baseUrl: root, fetch }),
    async events(path, onEvent, signal, method = "GET") {
      try {
        const response = await fetch(
          new Request(root + path, {
            method,
            headers: { accept: "text/event-stream" },
            signal: signal ?? null,
          }),
        );
        if (!response.ok) {
          throw apiError(response.status, await response.json().catch(() => null));
        }
        await readEvents(response, onEvent, signal);
      } catch (error) {
        if (!signal?.aborted) throw error;
      }
    },
  };
}
