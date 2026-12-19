/** The Electron main process: one window onto the server that this data directory has. */
import { readFileSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  powerMonitor,
  protocol,
  screen,
  session,
  shell,
  WebContentsView,
} from "electron";
import { AppImageUpdater, DebUpdater } from "electron-updater";
import { getAppCacheDir } from "electron-updater/out/AppAdapter.js";
import {
  ElectronHttpExecutor,
  NET_SESSION_NAME,
} from "electron-updater/out/electronHttpExecutor.js";
import { serveBackup } from "./backup.ts";
import { Connection, type State } from "./connection.ts";
import { APP_URL, isApp, isExternal } from "./links.ts";
import { dataDir, serverBinary, windowIcon } from "./paths.ts";
import { proxy } from "./proxy.ts";
import { busy, ensureServer, healthy } from "./server.ts";
import { RETRY_URL, type Status, statusPage } from "./status-page.ts";
import { replaceAppImage } from "./updates/appimage.ts";
import { installDeb } from "./updates/deb.ts";
import { serveUpdates } from "./updates/ipc.ts";
import { relaunch } from "./updates/relaunch.ts";
import { installKind, relaunchEnv } from "./updates/releases.ts";
import { SETTINGS_FILE } from "./updates/settings.ts";
import {
  allowedUrl,
  engineApp,
  feedFrom,
  GITHUB,
  observeInstall,
  prepare,
  Updater,
} from "./updates/updater.ts";
import { MINIMUM, restore } from "./window-state.ts";

const CHECK_EVERY = 2000;
/** A start slower than this shows the window before there is anything in it. */
const SHOW_ANYWAY = 2000;

let window: BrowserWindow | null = null;
let cover: WebContentsView | null = null;
let ready = false;
/** Whether the window holds the app's page, rather than nothing or a refusal. */
let loaded = false;
let quitting = false;
/**
 * What starts again after Restart to update installed a new version, once this app has quit: the
 * new AppImage, or (a .deb) the same path, whose files are now the new version's.
 */
let relaunchOn: string | null = null;
let relaunchWith: Record<string, string> = {};
let updater: Updater | null = null;

const userFile = (name: string) => join(app.getPath("userData"), name);

const connection = new Connection({
  connect: async () =>
    ensureServer({
      binary: serverBinary(process.env, {
        packaged: app.isPackaged,
        resources: process.resourcesPath,
        app: app.getAppPath(),
      }),
      data: dataDir(process.env),
      log: userFile("serve.log"),
      record: userFile("server-record"),
    }),
  healthy,
  changed: render,
});

function openOutside(url: string): void {
  if (isExternal(url)) void shell.openExternal(url);
}

function stretch(view: WebContentsView, onto: BrowserWindow): void {
  const [width = 0, height = 0] = onto.getContentSize();
  view.setBounds({ x: 0, y: 0, width, height });
}

/** Lays a status page over the app's page, which keeps what the user had on it. */
function show(onto: BrowserWindow, status: Status): void {
  if (!cover) {
    cover = new WebContentsView();
    cover.webContents.on("will-navigate", (event) => {
      event.preventDefault();
      if (event.url === RETRY_URL) connection.retry();
    });
    onto.contentView.addChildView(cover);
    stretch(cover, onto);
  }
  void cover.webContents.loadURL(statusPage(status)).catch(() => {});
  cover.webContents.focus();
  onto.show();
}

function uncover(from: BrowserWindow): void {
  if (!cover) return;
  from.contentView.removeChildView(cover);
  cover.webContents.close();
  cover = null;
  from.webContents.focus();
}

function render(state: State): void {
  if (state.kind === "failed") console.error(`morecode-desktop: ${state.message}`);
  if (!ready || !window || window.isDestroyed()) return;
  if (state.kind === "connected") {
    uncover(window);
    if (!loaded) void window.loadURL(APP_URL).catch(() => {});
  } else if (state.kind === "connecting" && state.again) {
    show(window, {
      title: "Reconnecting…",
      message: "Starting the MoreCode server again.",
      retry: false,
    });
  } else if (state.kind === "failed") {
    show(window, {
      title: "MoreCode cannot start its server",
      message: state.message,
      retry: true,
    });
  }
}

function savedState(): unknown {
  try {
    return JSON.parse(readFileSync(userFile("window-state.json"), "utf8"));
  } catch {
    return null;
  }
}

/**
 * The updater (docs/architecture/updates.md). Its settings are read first: with updates off, it
 * makes no request and no electron-updater.
 */
function startUpdates(): Updater {
  const version = app.getVersion();
  const kind = installKind(
    observeInstall({
      env: process.env,
      packaged: app.isPackaged,
      resources: process.resourcesPath,
      version,
    }),
  );
  const unsupported = kind.kind === "unsupported" ? kind.reason : null;
  let feed = GITHUB;
  try {
    feed = feedFrom(process.env);
  } catch {
    // The updater says why it is unsupported.
  }
  // electron-updater's own session: a request, a redirect included, goes only to `https` or to
  // the test feed.
  const net = session.fromPartition(NET_SESSION_NAME, { cache: false });
  net.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !allowedUrl(details.url, feed) });
  });
  const cache = getAppCacheDir();
  return new Updater({
    version,
    arch: process.arch,
    env: process.env,
    settingsFile: userFile(SETTINGS_FILE),
    logFile: userFile("updates.log"),
    unsupported,
    cache,
    packageType: kind.kind === "deb" ? "deb" : "AppImage",
    engine: () => {
      const adapter = engineApp({ version, userData: app.getPath("userData"), cache });
      const engine =
        kind.kind === "deb" ? new DebUpdater(null, adapter) : new AppImageUpdater(null, adapter);
      return prepare(engine, new ElectronHttpExecutor());
    },
    fetch: (url, init) => net.fetch(url, init),
    busy: () => busy(connection.server),
    install: async (update) => {
      if (kind.kind === "appimage") {
        const file = replaceAppImage(
          update.file,
          kind.file,
          join(homedir(), ".local/bin/morecode"),
        );
        relaunchOn = file;
        relaunchWith = relaunchEnv(kind);
        app.quit();
        return { outcome: "relaunch" };
      }
      if (kind.kind !== "deb") return { outcome: "failed", message: "nothing to install" };
      const done = await installDeb(update, { uid: process.getuid?.() ?? -1 });
      if (done.outcome === "relaunch") {
        relaunchOn = process.execPath;
        app.quit();
      }
      return done;
    },
  });
}

function createWindow(): void {
  const { maximized, ...bounds } = restore(
    savedState(),
    screen.getAllDisplays().map((display) => display.workArea),
  );
  const created = new BrowserWindow({
    ...bounds,
    minWidth: MINIMUM.width,
    minHeight: MINIMUM.height,
    title: "MoreCode",
    icon: windowIcon({
      packaged: app.isPackaged,
      resources: process.resourcesPath,
      app: app.getAppPath(),
    }),
    show: false,
    // Only this window gets the bridge; the cover over it gets no preload.
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      additionalArguments: [`--morecode-app-version=${app.getVersion()}`],
    },
  });
  window = created;
  // The menu is there for its shortcuts; it is never drawn.
  created.setMenuBarVisibility(false);
  if (maximized) created.maximize();
  // Electron keeps a page's zoom in the profile. One set when the menu still had it would stay.
  created.webContents.on("dom-ready", () => created.webContents.setZoomFactor(1));

  const fallback = setTimeout(() => created.show(), SHOW_ANYWAY);
  created.once("ready-to-show", () => created.show());
  created.once("show", () => {
    clearTimeout(fallback);
    updater?.start();
  });
  created.on("resize", () => cover && stretch(cover, created));
  created.on("close", () => {
    const state = { ...created.getNormalBounds(), maximized: created.isMaximized() };
    try {
      writeFileSync(userFile("window-state.json"), JSON.stringify(state));
    } catch (error) {
      console.error(`morecode-desktop: the window's place was not saved: ${error}`);
    }
  });
  created.on("closed", () => {
    clearTimeout(fallback);
    window = null;
    cover = null;
  });

  const page = created.webContents;
  page.on("did-navigate", (_event, url, status) => {
    loaded = isApp(url) && status < 400;
  });
  page.on("render-process-gone", () => {
    loaded = false;
    if (!quitting) page.reload();
  });
  page.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  page.on("will-navigate", (event) => {
    if (isApp(event.url)) return;
    event.preventDefault();
    openOutside(event.url);
  });
}

function start(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: "morecode",
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        codeCache: true,
      },
    },
  ]);
  // Before Electron is ready: the two start side by side.
  connection.start();

  app.on("second-instance", () => {
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", (event) => {
    event.preventDefault();
    if (quitting) return;
    quitting = true;
    // A launch from here on is a new app, not a nudge to this closing one.
    app.releaseSingleInstanceLock();
    updater?.stop();
    void connection.close().finally(() => {
      // The new version starts once this app has stopped its server and let go of the lock: with
      // the same arguments, on the new AppImage or the .deb's same path. Not `app.relaunch`
      // (relaunch.ts).
      if (relaunchOn) {
        relaunch({
          pid: process.pid,
          execPath: relaunchOn,
          args: process.argv.slice(1),
          env: relaunchWith,
        });
      }
      app.exit(0);
    });
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => app.quit());

  void app.whenReady().then(() => {
    protocol.handle("morecode", (request) =>
      proxy(request, connection.server, () => void connection.check()),
    );
    // Not the `viewMenu` role: its zoom would take the shortcuts that set the page's text sizes.
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: "fileMenu" },
        { role: "editMenu" },
        {
          label: "View",
          submenu: [
            { role: "reload" },
            { role: "forceReload" },
            { role: "toggleDevTools" },
            { role: "togglefullscreen" },
          ],
        },
      ]),
    );
    updater = startUpdates();
    serveUpdates(ipcMain, updater, () =>
      window && !window.isDestroyed() ? window.webContents : null,
    );
    serveBackup(
      ipcMain,
      {
        server: () => connection.server,
        choose: async (suggested) => {
          const options = {
            title: "Save a backup",
            defaultPath: join(app.getPath("downloads"), suggested),
            filters: [{ name: "MoreCode backup", extensions: ["db"] }],
          };
          const chosen =
            window && !window.isDestroyed()
              ? await dialog.showSaveDialog(window, options)
              : await dialog.showSaveDialog(options);
          return chosen.canceled || !chosen.filePath ? null : chosen.filePath;
        },
        write: (path, bytes) => writeFile(path, bytes),
      },
      () => (window && !window.isDestroyed() ? window.webContents : null),
    );
    powerMonitor.on("resume", () => updater?.resumed());
    createWindow();
    ready = true;
    render(connection.state);
    setInterval(() => void connection.check(), CHECK_EVERY);
  });
}

if (app.requestSingleInstanceLock()) start();
else app.quit();
