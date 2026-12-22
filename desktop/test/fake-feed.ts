/**
 * A fake GitHub for the updater's tests: an HTTP server on 127.0.0.1 that answers the release list
 * and serves each release's files, with manifests written by `scripts/release.py manifest`, the
 * code a release uses. The updater reaches it through `MORECODE_UPDATE_FEED`. Nothing leaves the
 * machine.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import {
  type ClientRequest,
  createServer,
  type IncomingMessage,
  type RequestOptions,
  request,
} from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import {
  configureRequestOptions,
  configureRequestUrl,
  type DownloadOptions,
  HttpExecutor,
} from "builder-util-runtime";

const root = resolve(import.meta.dirname, "../..");

/** The bundled Python, as `scripts/checks.sh` requires it, else the host's. */
const python = existsSync(join(root, "runtime/python/bin/python3"))
  ? join(root, "runtime/python/bin/python3")
  : "python3";

/** The four packages of a version, as a release has them; the AppImage is a small script. */
const PACKAGES = (version: string) => [
  `MoreCode-${version}-x86_64.AppImage`,
  `MoreCode-${version}-amd64.deb`,
  `MoreCode-${version}-arm64.AppImage`,
  `MoreCode-${version}-arm64.deb`,
];

export interface Published {
  readonly tag: string;
  readonly version: string;
  /** The AppImage of this machine's architecture, as served. */
  readonly appImage: string;
}

export interface ReleaseOptions {
  readonly prerelease?: boolean;
  readonly draft?: boolean;
  /** Serve an AppImage whose sha512 is not the manifest's. */
  readonly damaged?: boolean;
  /** Leave the manifests out, as 0.1.x releases have none. */
  readonly noManifests?: boolean;
  /** A folder of built packages (scripts/update-smoke.sh): those in it are served as they are. */
  readonly from?: string;
  /** The release's notes as GitHub gives them; by default `NOTES` of its version. */
  readonly body?: string;
}

/** When the fake feed's releases were published. */
export const PUBLISHED_AT = "2026-12-19T03:43:00Z";

/** Where GitHub's API redirects the release list of a repository that moved: its id. */
export const MOVED_LIST = "/repositories/1/releases";

/** A release's notes, then an Install block as `scripts/release.py` writes one. */
export const NOTES = (version: string) =>
  `### Features\n\n- the notes of ${version}\n\n## Install\n\nDownload \`MoreCode-${version}-amd64.deb\`.\n`;

export interface FakeFeed {
  /** `http://127.0.0.1:<port>`, for `MORECODE_UPDATE_FEED`. */
  readonly url: string;
  /** Every request's path, in order. */
  readonly requests: string[];
  publish(tag: string, options?: ReleaseOptions): Published;
  /** Answer the release list with this status (a 403 is GitHub's rate limit). */
  failList(status: number | null): void;
  /** Rename the organization: the old addresses answer 301, as GitHub's do. */
  move(owner: string): void;
  close(): Promise<void>;
}

export async function fakeFeed(dir: string): Promise<FakeFeed> {
  const releases: {
    tag: string;
    prerelease: boolean;
    draft: boolean;
    assets: string[];
    body: string;
  }[] = [];
  const requests: string[] = [];
  let listStatus: number | null = null;
  let movedTo: string | null = null;

  const server = createServer((req, res) => {
    const { pathname: path, search } = new URL(req.url ?? "/", "http://feed");
    requests.push(path);
    const old = movedTo && /^\/(?:repos\/)?anydagorg\/morecode\/releases(.*)$/.exec(path);
    if (old) {
      // GitHub sends the list to the repository's id, and a file to the new owner's address.
      const to = path.startsWith("/repos/") ? MOVED_LIST : `/${movedTo}/morecode/releases${old[1]}`;
      res.writeHead(301, { location: `http://${req.headers.host}${to}${search}` });
      res.end();
      return;
    }
    if (path === (movedTo ? MOVED_LIST : "/repos/anydagorg/morecode/releases")) {
      if (listStatus !== null) {
        res.writeHead(listStatus, { "content-type": "application/json" });
        res.end('{"message":"no"}');
        return;
      }
      const body = releases.map(({ tag, prerelease, draft, assets, body }) => ({
        tag_name: tag,
        prerelease,
        draft,
        assets: assets.map((name) => ({ name })),
        body,
        published_at: PUBLISHED_AT,
      }));
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
      return;
    }
    const file = /^\/[^/]+\/morecode\/releases\/download\/([^/]+)\/([^/]+)$/.exec(path);
    const local = file && join(dir, decodeURIComponent(file[1] ?? ""), file[2] ?? "");
    if (local && existsSync(local)) {
      const bytes = readFileSync(local);
      res.writeHead(200, { "content-length": bytes.length });
      res.end(bytes);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;

  return {
    url: `http://127.0.0.1:${port}`,
    requests,
    publish(tag, options = {}) {
      const version = tag.replace(/^v/, "");
      const folder = join(dir, tag);
      mkdirSync(folder, { recursive: true });
      for (const name of PACKAGES(version)) {
        const built = options.from && join(options.from, name);
        if (built && existsSync(built)) {
          copyFileSync(built, join(folder, name));
          continue;
        }
        const head = name.endsWith(".AppImage") ? `#!/bin/sh\necho ${version}\n` : "";
        writeFileSync(join(folder, name), Buffer.concat([Buffer.from(head), randomBytes(65_536)]), {
          mode: 0o755,
        });
      }
      const assets = PACKAGES(version);
      if (!options.noManifests) {
        const made = spawnSync(
          python,
          ["-I", "-B", join(root, "scripts/release.py"), "manifest", version, folder],
          { encoding: "utf8" },
        );
        if (made.status !== 0) throw new Error(`release.py manifest: ${made.stderr}`);
        assets.push("latest-linux.yml", "latest-linux-arm64.yml");
      }
      const arch = process.arch === "arm64" ? "arm64" : "x86_64";
      const appImage = join(folder, `MoreCode-${version}-${arch}.AppImage`);
      if (options.damaged) {
        // The same size, one byte different.
        const bytes = readFileSync(appImage);
        bytes[bytes.length - 1] = (bytes.at(-1) ?? 0) ^ 0xff;
        writeFileSync(appImage, bytes);
      }
      releases.push({
        tag,
        prerelease: options.prerelease ?? version.includes("-"),
        draft: options.draft ?? false,
        assets,
        body: options.body ?? NOTES(version),
      });
      return { tag, version, appImage };
    },
    failList(status) {
      listStatus = status;
    },
    move(owner) {
      movedTo = owner;
    },
    close: () =>
      new Promise<void>((done) => {
        server.closeAllConnections();
        server.close(() => done());
      }),
  };
}

/**
 * electron-updater's HTTP client in Node, where the app has Electron's (`net`). The same calls,
 * the download included, as `ElectronHttpExecutor` makes them.
 */
export class NodeHttp extends HttpExecutor<ClientRequest> {
  createRequest(options: RequestOptions, callback: (response: IncomingMessage) => void) {
    const made = request(options);
    made.on("response", callback);
    return made;
  }

  download(url: URL, destination: string, options: DownloadOptions): Promise<string> {
    return options.cancellationToken.createPromise<string>((done, fail, onCancel) => {
      const requestOptions: RequestOptions = { headers: options.headers ?? undefined };
      configureRequestUrl(url, requestOptions);
      configureRequestOptions(requestOptions);
      this.doDownload(
        requestOptions,
        {
          destination,
          options,
          onCancel,
          callback: (error) => (error ? fail(error) : done(destination)),
          responseHandler: null,
        },
        0,
      );
    });
  }
}
