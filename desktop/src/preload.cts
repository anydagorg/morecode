/**
 * The main window's preload: `window.morecodeDesktop`, and nothing else of Electron's.
 *
 * A sandboxed preload is CommonJS and can require only Electron's own modules, so this file
 * imports nothing of ours at run time. The channel names are repeated here, and their type, taken
 * from `bridge.ts`, makes the compiler refuse a name that differs.
 */
import type { DesktopBridge, IPC, UpdateState } from "./bridge.ts" with {
  "resolution-mode": "import",
};

const { contextBridge, ipcRenderer } = require("electron") as typeof import("electron");

const channels: typeof IPC = {
  state: "updates:state",
  check: "updates:check",
  download: "updates:download",
  retry: "updates:retry",
  restart: "updates:restart",
  settings: "updates:settings",
  setSettings: "updates:set-settings",
  changed: "updates:changed",
  saveBackup: "data:save-backup",
};

/** The main process gives the app's version as an argument (`webPreferences`). */
const versionArgument = "--morecode-app-version=";
const appVersion =
  process.argv.find((arg) => arg.startsWith(versionArgument))?.slice(versionArgument.length) ?? "";

const bridge: DesktopBridge = {
  version: 4,
  appVersion,
  data: {
    saveBackup: () => ipcRenderer.invoke(channels.saveBackup),
  },
  updates: {
    state: () => ipcRenderer.invoke(channels.state),
    onState: (listener) => {
      const heard = (_event: unknown, state: UpdateState) => listener(state);
      ipcRenderer.on(channels.changed, heard);
      return () => {
        ipcRenderer.removeListener(channels.changed, heard);
      };
    },
    check: () => ipcRenderer.invoke(channels.check),
    download: () => ipcRenderer.invoke(channels.download),
    retry: () => ipcRenderer.invoke(channels.retry),
    restart: () => ipcRenderer.invoke(channels.restart),
    settings: () => ipcRenderer.invoke(channels.settings),
    setSettings: (change) => ipcRenderer.invoke(channels.setSettings, change),
  },
};

contextBridge.exposeInMainWorld("morecodeDesktop", bridge);
