/**
 * The updater: it asks GitHub for the release list, picks the release by the channel rule, has
 * electron-updater check that release's manifest and download its file, and installs it on
 * Restart to update (docs/architecture/updates.md).
 *
 * `main.ts` hands it electron-updater's updater and what it needs of the app, so it runs in Node
 * without Electron: the tests drive the real electron-updater against a loopback feed.
 */
import { spawnSync } from "node:child_process";
import {
  accessSync,
  appendFileSync,
  constants,
  existsSync,
  mkdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import type { AppUpdater, CancellationToken, ProgressInfo, UpdateInfo } from "electron-updater";
import type { AppAdapter } from "electron-updater/out/AppAdapter.js";
import type { CheckResult, RestartResult, UpdateSettings, UpdateState } from "../bridge.ts";
import type { UpdatesPort } from "./port.ts";
import {
  appImageRun,
  type Choice,
  choose,
  DEB_RESOURCES,
  type InstallFacts,
  manifestFor,
  releasesFrom,
} from "./releases.ts";
import { effective, readStored, type Stored, withChange, writeSettings } from "./settings.ts";
import { apply, type Event, initial, type Machine } from "./state.ts";

type Env = Readonly<Record<string, string | undefined>>;

/** The first check, after the window shows. */
export const FIRST_CHECK_MS = 10_000;
/** Then one every 4 hours, and on resume when the last is older than that. */
export const EVERY_MS = 4 * 60 * 60 * 1000;
/** How long the release list may take. */
const LIST_TIMEOUT_MS = 30_000;
/** `updates.log` starts again past this size. */
const LOG_LIMIT = 256 * 1024;

const OWNER_REPO = "anydagorg/morecode";

/** Where the release list and the files come from. */
export interface Feed {
  /** `https://api.github.com`, or the test feed. */
  readonly api: string;
  /** `https://github.com`, or the test feed. */
  readonly downloads: string;
  /** The test feed's origin, the one address besides `https` that a request may go to. */
  readonly loopback: string | null;
}

export const GITHUB: Feed = {
  api: "https://api.github.com",
  downloads: "https://github.com",
  loopback: null,
};

/**
 * GitHub, or `MORECODE_UPDATE_FEED`, which the tests set: accepted only as `http://127.0.0.1:<port>`
 * or `http://[::1]:<port>`. Anything else throws.
 */
export function feedFrom(env: Env): Feed {
  const given = env.MORECODE_UPDATE_FEED;
  if (given === undefined || given === "") return GITHUB;
  const match = /^http:\/\/(127\.0\.0\.1|\[::1\]):(\d{1,5})\/?$/.exec(given);
  const port = Number(match?.[2]);
  if (!match || port < 1 || port > 65535) {
    throw new Error("MORECODE_UPDATE_FEED must be http://127.0.0.1:<port> or http://[::1]:<port>");
  }
  const origin = `http://${match[1]}:${port}`;
  return { api: origin, downloads: origin, loopback: origin };
}

export const releasesUrl = (feed: Feed): string =>
  `${feed.api}/repos/${OWNER_REPO}/releases?per_page=50`;

/** The generic provider's URL for a release: its files and manifests are there. */
export const downloadsUrl = (feed: Feed, tag: string): string =>
  `${feed.downloads}/${OWNER_REPO}/releases/download/${encodeURIComponent(tag)}/`;

/** Whether an update request may go to `url`: `https`, or the test feed. Redirects included. */
export function allowedUrl(url: string, feed: Feed): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.origin === feed.loopback;
  } catch {
    return false;
  }
}

/** An HTTP status that is not a success, from the release list. */
export class HttpStatus extends Error {
  constructor(readonly status: number) {
    super(`GitHub answered ${status}`);
    this.name = "HttpStatus";
  }
}

const codes = (error: unknown): string[] => {
  const found: string[] = [];
  for (let at: unknown = error, depth = 0; at && depth < 4; depth++) {
    const { code, name, message } = at as { code?: unknown; name?: unknown; message?: unknown };
    for (const value of [code, name, message]) if (typeof value === "string") found.push(value);
    at = (at as { cause?: unknown }).cause;
  }
  return found;
};

/**
 * Why a check failed, in words for the Settings screen's Check now. The timer's checks say
 * nothing: this goes to `updates.log` only.
 */
export function checkFailure(error: unknown): string {
  const status =
    error instanceof HttpStatus ? error.status : (error as { statusCode?: unknown })?.statusCode;
  if (status === 403 || status === 429) {
    return "GitHub's limit on checks was reached: try again in an hour";
  }
  if (typeof status === "number" && status >= 500) return `GitHub is not answering (${status})`;
  if (typeof status === "number" && status >= 400) return `GitHub answered ${status}`;
  const said = codes(error).join(" ");
  if (/ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED/.test(said)) {
    return "GitHub could not be found: is there a network?";
  }
  if (/TimeoutError|ETIMEDOUT|ERR_TIMED_OUT|timed out/i.test(said)) {
    return "GitHub did not answer in time";
  }
  if (
    /ENETUNREACH|EHOSTUNREACH|ECONNREFUSED|ECONNRESET|ERR_INTERNET_DISCONNECTED|ERR_NETWORK|ERR_CONNECTION|ERR_ADDRESS_UNREACHABLE|fetch failed/.test(
      said,
    )
  ) {
    return "No network";
  }
  return firstLine(error);
}

function firstLine(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.split("\n")[0]?.trim() || "unknown error";
}

/** Why a download failed, short enough for the button. */
export function downloadFailure(error: unknown): string {
  if (codes(error).includes("ERR_CHECKSUM_MISMATCH")) {
    return "The download was damaged: its sha512 did not match";
  }
  const why = checkFailure(error);
  return `The download failed: ${why}`;
}

/** electron-updater's folder for this app in the cache; its `pending` holds a download. */
export const CACHE_NAME = "morecode-desktop-updater";

/**
 * What electron-updater is told about the app. Its configuration file (`app-update.yml`, which
 * electron-builder writes only for apps that publish with it) names the cache folder.
 */
export function engineApp(options: {
  readonly version: string;
  readonly userData: string;
  readonly cache: string;
}): AppAdapter {
  const config = join(options.cache, CACHE_NAME, "app-update.yml");
  mkdirSync(dirname(config), { recursive: true });
  writeFileSync(config, `updaterCacheDirName: ${CACHE_NAME}\n`);
  return {
    version: options.version,
    name: "MoreCode",
    isPackaged: true,
    appUpdateConfigPath: config,
    userDataPath: options.userData,
    baseCachePath: options.cache,
    whenReady: () => Promise.resolve(),
    // The updater never relaunches or quits the app: Restart to update does (`install`).
    relaunch: () => {},
    quit: () => {},
    onQuit: () => {},
  };
}

/**
 * Sets electron-updater's updater as the design has it, with `http` as its HTTP client (Electron's
 * in the app, Node's in the tests). Its `channel` is never set: that turns `allowDowngrade` on.
 */
export function prepare<T extends AppUpdater>(engine: T, http: unknown): T {
  engine.autoDownload = true;
  engine.autoInstallOnAppQuit = false;
  engine.allowDowngrade = false;
  engine.disableDifferentialDownload = true;
  // A failure is logged once, by this file, to `updates.log`.
  engine.logger = null;
  // Given an app adapter, electron-updater leaves its HTTP client to be set.
  (engine as unknown as { httpExecutor: unknown }).httpExecutor = http;
  return engine;
}

/** A downloaded update, whose sha512 electron-updater has matched against the manifest. */
export interface Downloaded {
  readonly file: string;
  readonly version: string;
  /** The release's tag. */
  readonly tag: string;
  /** The manifest's sha512 of the file, base64: the .deb's install checks it again. */
  readonly sha512: string;
}

/** The manifest's sha512 of a file that electron-updater downloaded, or null. */
export function sha512For(info: UpdateInfo, file: string): string | null {
  const name = basename(file);
  const entry = info.files.find((each) => {
    try {
      return basename(decodeURIComponent(new URL(each.url, "http://feed/").pathname)) === name;
    } catch {
      return false;
    }
  });
  return entry?.sha512 ?? null;
}

/** What `install` did with a downloaded update. */
export type InstallOutcome =
  | { readonly outcome: "relaunch" }
  | { readonly outcome: "cancelled" }
  | {
      readonly outcome: "failed";
      readonly message: string;
      /** The release page, when the installer could not get permission and the .deb can be taken by hand. */
      readonly releasePage?: string;
    };

export interface Options {
  /** The running version. */
  readonly version: string;
  /** `process.arch`. */
  readonly arch: string;
  readonly env: Env;
  /** `updates.json` in the profile. */
  readonly settingsFile: string;
  /** `updates.log` in the profile. */
  readonly logFile: string;
  /** Why this install cannot update (`installKind`), or null. */
  readonly unsupported: string | null;
  /** electron-updater's cache, which holds `CACHE_NAME`. */
  readonly cache: string;
  /** Makes electron-updater's updater, `prepare`d. Called once, at the first check. */
  readonly engine: () => AppUpdater;
  /** Asks for the release list. */
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>;
  /** Whether a run is going or queued. */
  readonly busy: () => Promise<boolean>;
  /** Installs the downloaded update, and on success has the app relaunch on it. */
  readonly install: (update: Downloaded) => Promise<InstallOutcome>;
  readonly now?: () => Date;
}

export class Updater implements UpdatesPort {
  readonly #options: Options;
  readonly #feed: Feed;
  readonly #manifest: string;
  readonly #listeners = new Set<(state: UpdateState) => void>();
  #stored: Stored;
  #machine: Machine;
  #engine: AppUpdater | null = null;
  /** Bumped to drop what a check or a download under way would still do. */
  #generation = 0;
  #abort: AbortController | null = null;
  #download: CancellationToken | null = null;
  /**
   * Settles when the last download has, cancelled or not: until then electron-updater hands its
   * promise to any new download.
   */
  #downloaded: Promise<void> = Promise.resolve();
  #checking: Promise<CheckResult> | null = null;
  /** The downloaded update, once `ready`. */
  #ready: Downloaded | null = null;
  #timers: NodeJS.Timeout[] = [];

  constructor(options: Options) {
    this.#options = options;
    this.#stored = readStored(options.settingsFile);
    let reason = options.unsupported;
    let feed = GITHUB;
    try {
      feed = feedFrom(options.env);
    } catch (error) {
      reason ??= firstLine(error);
    }
    const manifest = manifestFor(options.arch);
    if (manifest === null) reason ??= `no updates are built for ${options.arch}`;
    this.#feed = feed;
    this.#manifest = manifest ?? "";
    this.#machine = initial(reason, effective(this.#stored, options.env).enabled);
  }

  /** The window has shown: the first check in 10 s, then every 4 hours. */
  start(): void {
    if (this.#timers.length > 0 || this.#machine.state.kind === "unsupported") return;
    this.#timers.push(
      setTimeout(() => void this.#check(), FIRST_CHECK_MS),
      setInterval(() => void this.#check(), EVERY_MS),
    );
  }

  /** Back from sleep: a check, if the last answered one is older than the interval. */
  resumed(): void {
    if (this.#timers.length === 0) return;
    const last = this.#machine.checkedAt;
    if (last === null || this.#now().getTime() - Date.parse(last) >= EVERY_MS) {
      void this.#check();
    }
  }

  /** Stops the timers and what is under way; the app is quitting. */
  stop(): void {
    for (const timer of this.#timers) clearTimeout(timer);
    this.#timers = [];
    this.#cancel();
  }

  async state(): Promise<UpdateState> {
    return this.#machine.state;
  }

  onState(listener: (state: UpdateState) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  check(): Promise<CheckResult> {
    return this.#check();
  }

  async retry(): Promise<void> {
    const state = this.#machine.state;
    if (state.kind !== "error") return;
    if (state.stage === "install") this.#emit({ type: "retry" });
    else void this.#check();
  }

  async restart(): Promise<RestartResult> {
    const state = this.#machine.state;
    const update = this.#ready;
    if (state.kind !== "ready" || update === null) {
      return { ok: false, reason: "failed", message: "No update is ready to install" };
    }
    if (await this.#options.busy()) {
      this.#emit({ type: "restart-busy" });
      return { ok: false, reason: "busy", message: "A run is going: restart when it ends" };
    }
    // The state may have moved while the server was asked.
    if (this.#machine.state !== state) {
      return { ok: false, reason: "failed", message: "No update is ready to install" };
    }
    this.#emit({ type: "restart" });
    let done: InstallOutcome;
    try {
      done = await this.#options.install(update);
    } catch (error) {
      done = { outcome: "failed", message: firstLine(error) };
    }
    if (done.outcome === "relaunch") {
      this.stop();
      return { ok: true };
    }
    if (done.outcome === "cancelled") {
      this.#emit({ type: "install-cancelled" });
      return { ok: false, reason: "cancelled", message: "Update cancelled" };
    }
    this.#log(`install of ${state.version} failed: ${done.message}`);
    this.#emit({
      type: "install-failed",
      message: done.message,
      ...(done.releasePage === undefined ? {} : { releasePage: done.releasePage }),
    });
    return { ok: false, reason: "failed", message: done.message };
  }

  async settings(): Promise<UpdateSettings> {
    return effective(this.#stored, this.#options.env);
  }

  async setSettings(change: Partial<Stored>): Promise<UpdateSettings> {
    const { env, settingsFile } = this.#options;
    const before = effective(this.#stored, env);
    const stored = withChange(this.#stored, change, env);
    writeSettings(settingsFile, stored);
    this.#stored = stored;
    const after = effective(stored, env);
    if (before.enabled && !after.enabled) {
      this.#cancel();
      // Not the file an install is reading (the .deb's password dialog may be open).
      if (this.#machine.state.kind !== "installing") this.#drop();
      this.#emit({ type: "toggled", enabled: false });
    } else if (!before.enabled && after.enabled) {
      this.#emit({ type: "toggled", enabled: true });
      void this.#check();
    } else if (after.enabled && before.channel !== after.channel) {
      this.#cancel();
      this.#emit({ type: "channel-changed" });
      void this.#check();
    }
    return after;
  }

  #now(): Date {
    return this.#options.now?.() ?? new Date();
  }

  #emit(event: Event): void {
    const before = this.#machine.state;
    this.#machine = apply(this.#machine, event);
    const state = this.#machine.state;
    if (state === before) return;
    if (state.kind !== "ready" && state.kind !== "installing" && state.kind !== "error") {
      this.#ready = null;
    }
    for (const listener of this.#listeners) listener(state);
  }

  #log(line: string): void {
    const { logFile } = this.#options;
    try {
      mkdirSync(dirname(logFile), { recursive: true });
      const full = existsSync(logFile) && statSync(logFile).size > LOG_LIMIT;
      const text = `${this.#now().toISOString()} ${line}\n`;
      if (full) writeFileSync(logFile, text);
      else appendFileSync(logFile, text);
    } catch {
      // A log that cannot be written is not worth failing over.
    }
  }

  /** Drops what a check or a download under way would still do. */
  #cancel(): void {
    this.#generation++;
    this.#abort?.abort();
    this.#abort = null;
    this.#download?.cancel();
    this.#download = null;
    this.#checking = null;
  }

  /** Deletes a pending download, which no channel now offers or the toggle turned off. */
  #drop(): void {
    this.#ready = null;
    rmSync(join(this.#options.cache, CACHE_NAME, "pending"), { recursive: true, force: true });
  }

  #check(): Promise<CheckResult> {
    const state = this.#machine.state;
    if (state.kind === "unsupported") return Promise.resolve({ ok: false, message: state.reason });
    if (state.kind === "disabled") {
      return Promise.resolve({ ok: false, message: "Checking for updates is off" });
    }
    if (this.#checking) return this.#checking;
    const checks = state.kind === "idle" || (state.kind === "error" && state.stage === "download");
    if (!checks) return Promise.resolve({ ok: true, state });
    const running = this.#run();
    this.#checking = running;
    void running.finally(() => {
      if (this.#checking === running) this.#checking = null;
    });
    return running;
  }

  async #choose(signal: AbortSignal): Promise<Choice | null> {
    const response = await this.#options.fetch(releasesUrl(this.#feed), {
      headers: {
        accept: "application/vnd.github+json",
        "user-agent": `MoreCode/${this.#options.version}`,
      },
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(LIST_TIMEOUT_MS)]),
    });
    if (!response.ok) throw new HttpStatus(response.status);
    return choose(releasesFrom(await response.json()), {
      running: this.#options.version,
      channel: this.#stored.channel,
      manifest: this.#manifest,
    });
  }

  async #run(): Promise<CheckResult> {
    const generation = ++this.#generation;
    const current = () => generation === this.#generation;
    const answer = (): CheckResult => ({ ok: true, state: this.#machine.state });
    const abort = new AbortController();
    this.#abort = abort;
    this.#emit({ type: "check" });
    try {
      const choice = await this.#choose(abort.signal);
      if (!current()) return answer();
      if (choice === null) return this.#none();
      const engine = this.#engine ?? this.#made();
      await this.#downloaded;
      if (!current()) return answer();
      engine.setFeedURL({ provider: "generic", url: downloadsUrl(this.#feed, choice.tag) });
      const result = await engine.checkForUpdates();
      if (!current()) {
        result?.cancellationToken?.cancel();
        return answer();
      }
      if (!result?.isUpdateAvailable || !result.downloadPromise) return this.#none();
      const { version } = result.updateInfo;
      if (version !== choice.version) {
        result.cancellationToken?.cancel();
        throw new Error(`the manifest of ${choice.tag} is for ${version}`);
      }
      this.#emit({ type: "checked", at: this.#now().toISOString(), version });
      this.#download = result.cancellationToken ?? null;
      this.#downloaded = result.downloadPromise.then(
        () => {},
        () => {},
      );
      this.#emit({ type: "download-started" });
      void this.#follow(result.downloadPromise, generation, choice.tag, result.updateInfo);
      return answer();
    } catch (error) {
      if (!current()) return answer();
      const message = checkFailure(error);
      this.#log(`check failed: ${message}`);
      this.#emit({ type: "check-failed" });
      return { ok: false, message };
    } finally {
      if (this.#abort === abort) this.#abort = null;
    }
  }

  /** The check found nothing above this version: a download of another one is of no use. */
  #none(): CheckResult {
    this.#drop();
    this.#emit({ type: "checked", at: this.#now().toISOString(), version: null });
    return { ok: true, state: this.#machine.state };
  }

  async #follow(
    download: Promise<unknown[]>,
    generation: number,
    tag: string,
    info: UpdateInfo,
  ): Promise<void> {
    const current = () => generation === this.#generation;
    try {
      const [file] = await download;
      if (!current()) return;
      this.#download = null;
      if (typeof file !== "string") throw new Error("electron-updater gave no file");
      const sha512 = sha512For(info, file);
      if (sha512 === null) throw new Error(`the manifest gives no sha512 for ${basename(file)}`);
      this.#ready = { file, version: info.version, tag, sha512 };
      this.#emit({ type: "downloaded" });
    } catch (error) {
      if (!current()) return;
      this.#download = null;
      const message = downloadFailure(error);
      this.#log(`${message}: ${firstLine(error)}`);
      this.#emit({ type: "download-failed", message });
    }
  }

  /** electron-updater's updater, made at the first check: off, it is never made. */
  #made(): AppUpdater {
    const engine = this.#options.engine();
    engine.on("download-progress", (info: ProgressInfo) => {
      this.#emit({ type: "progress", percent: Math.floor(info.percent) });
    });
    this.#engine = engine;
    return engine;
  }
}

/** What the shell sees of itself, for `installKind`. */
export function observeInstall(options: {
  readonly env: Env;
  readonly packaged: boolean;
  readonly resources: string;
  readonly version: string;
}): InstallFacts {
  const { env, packaged, resources, version } = options;
  const appImage = env.APPIMAGE || undefined;
  let appImageFolderWritable = false;
  if (appImage?.startsWith("/")) {
    try {
      accessSync(dirname(appImage), constants.W_OK);
      appImageFolderWritable = true;
    } catch {
      // Read-only, or gone.
    }
  }
  let debVersion: string | null = null;
  if (packaged && appImage === undefined && resources === DEB_RESOURCES) {
    // dpkg-query's own placeholder, not JavaScript's.
    // biome-ignore lint/suspicious/noTemplateCurlyInString: dpkg-query's format
    const asked = spawnSync("dpkg-query", ["-W", "-f=${Version}", "morecode-desktop"], {
      encoding: "utf8",
      timeout: 5000,
    });
    if (asked.status === 0) debVersion = asked.stdout.trim();
  }
  return {
    packaged,
    appImage,
    appImageFolderWritable,
    appImageRun: appImageRun(env, resources),
    resources,
    debVersion,
    pkexec: existsSync("/usr/bin/pkexec"),
    version,
  };
}
