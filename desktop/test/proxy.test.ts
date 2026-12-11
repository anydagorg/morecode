import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { proxy } from "../src/proxy.ts";

const server = { host: "127.0.0.1", port: 4400, pid: 1, token: "secret" };

function recorder() {
  const sent: { url: string; init: RequestInit }[] = [];
  const send = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    sent.push({ url: String(url), init: init ?? {} });
    return new Response("ok");
  });
  return { sent, send: send as typeof fetch };
}

describe("morecode://", () => {
  it("sends a request on with the token and without the page's own credentials", async () => {
    const { sent, send } = recorder();
    const request = new Request("morecode://app/api/drafts/two-sum?x=1", {
      method: "PUT",
      headers: {
        "content-type": "application/json",
        cookie: "a=b",
        origin: "morecode://app",
        authorization: "Bearer page",
      },
      body: '{"code":"é"}',
    });
    const response = await proxy(request, server, undefined, send);
    expect(await response.text()).toBe("ok");
    const [{ url, init } = { url: "", init: {} as RequestInit }] = sent;
    expect(url).toBe("http://127.0.0.1:4400/api/drafts/two-sum?x=1");
    expect(init.method).toBe("PUT");
    expect(new TextDecoder().decode(init.body as ArrayBuffer)).toBe('{"code":"é"}');
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer secret");
    expect(headers.get("content-type")).toBe("application/json");
    expect(headers.get("cookie")).toBeNull();
    expect(headers.get("origin")).toBeNull();
  });

  it("never sends anything but to the server, whatever the path", async () => {
    await fc.assert(
      fc.asyncProperty(fc.webPath(), fc.webQueryParameters(), async (path, query) => {
        const { sent, send } = recorder();
        for (const prefix of ["", "/", "//evil.example", "/..", "/%2e%2e"]) {
          await proxy(
            new Request(`morecode://app/${prefix}${path}?${query}`),
            server,
            undefined,
            send,
          );
        }
        for (const { url } of sent) expect(new URL(url).origin).toBe("http://127.0.0.1:4400");
      }),
    );
  });

  it("refuses other hosts and sends nothing", async () => {
    const { sent, send } = recorder();
    for (const url of ["morecode://other/api/health", "morecode://app:1@x/", "https://app/"]) {
      let request: Request;
      try {
        request = new Request(url);
      } catch {
        continue;
      }
      expect((await proxy(request, server, undefined, send)).status).toBe(404);
    }
    expect(sent).toEqual([]);
  });

  it("answers in the server's error shape while there is no server", async () => {
    const response = await proxy(new Request("morecode://app/api/health"), null);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ code: "server_unreachable" });
  });

  it("says so when the server does not take the request", async () => {
    const lost = vi.fn();
    const send = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    const response = await proxy(new Request("morecode://app/"), server, lost, send);
    expect(response.status).toBe(502);
    expect(lost).toHaveBeenCalledOnce();
  });
});
