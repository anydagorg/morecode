/** The Electron main process: one window onto the server that this data directory has. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  protocol,
  screen,
  shell,
  WebContentsView,
} from "electron";
import { Connection, type State } from "./connection.ts";
import { APP_URL, isApp, isExternal } from "./links.ts";
import { dataDir, serverBinary, windowIcon } from "./paths.ts";
import { proxy } from "./proxy.ts";
import { ensureServer, healthy } from "./server.ts";
import { RETRY_URL, type Status, statusPage } from "./status-page.ts";
import { serveUpdates } from "./updates/ipc.ts";
import { notBuiltYet } from "./updates/port.ts";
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

  const fallback = setTimeout(() => created.show(), SHOW_ANYWAY);
  created.once("ready-to-show", () => created.show());
  created.once("show", () => clearTimeout(fallback));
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
    void connection.close().finally(() => app.exit(0));
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => app.quit());

  void app.whenReady().then(() => {
    protocol.handle("morecode", (request) =>
      proxy(request, connection.server, () => void connection.check()),
    );
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([{ role: "fileMenu" }, { role: "editMenu" }, { role: "viewMenu" }]),
    );
    serveUpdates(ipcMain, notBuiltYet(), () =>
      window && !window.isDestroyed() ? window.webContents : null,
    );
    createWindow();
    ready = true;
    render(connection.state);
    setInterval(() => void connection.check(), CHECK_EVERY);
  });
}

if (app.requestSingleInstanceLock()) start();
else app.quit();
