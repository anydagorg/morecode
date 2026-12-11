/**
 * Choosing a release, with no I/O: which kind of install this is, which manifest its
 * architecture reads, and the channel rule over GitHub's list of releases
 * (docs/architecture/updates.md, "Which kind of install" and "Choosing a release").
 */
import { compare, gt, parse } from "semver";
import type { Channel } from "../bridge.ts";

/** What the shell sees of itself at start-up, gathered by `observeInstall` in `updater.ts`. */
export interface InstallFacts {
  /** `app.isPackaged`: false in a checkout and in `npm run desktop:dev`. */
  readonly packaged: boolean;
  /** `$APPIMAGE`, as the AppImage's runtime sets it. */
  readonly appImage: string | undefined;
  /** Whether the user can write the folder that `$APPIMAGE` is in. */
  readonly appImageFolderWritable: boolean;
  /** How the AppImage's runtime started this run: `appImageRun`. */
  readonly appImageRun: AppImageRun;
  /** Electron's `process.resourcesPath`. */
  readonly resources: string;
  /** The version `dpkg-query -W morecode-desktop` names, or null. */
  readonly debVersion: string | null;
  /** Whether `/usr/bin/pkexec` exists. */
  readonly pkexec: boolean;
  /** The running version. */
  readonly version: string;
}

export type InstallKind =
  | {
      readonly kind: "appimage";
      readonly file: string;
      /** Run with `--appimage-extract-and-run`: the new file must be started the same way. */
      readonly extracted: boolean;
    }
  | { readonly kind: "deb" }
  | { readonly kind: "unsupported"; readonly reason: string };

/** How the AppImage's runtime started the app: mounted, or unpacked into the temporary folder. */
export type AppImageRun = "mounted" | "extracted" | "unknown";

/**
 * The runtime of an AppImage run with `--appimage-extract-and-run` (or `APPIMAGE_EXTRACT_AND_RUN`)
 * unpacks the image into `${TMPDIR:-/tmp}/appimage_extracted_<md5 of the file>` and sets `$APPDIR`
 * to that folder, where a mount is `/tmp/.mount_<random>` (type2-runtime's `runtime.c`). It takes
 * the argument before the app sees its own arguments, and sets no variable for it.
 *
 * `$APPDIR` with no part named like an unpacked image is a mount. One that has must be
 * exactly what the runtime makes and hold this app's resources, or the answer is `unknown`, and the
 * updater is not offered rather than guessing how the new file must be started.
 */
export function appImageRun(
  env: Readonly<Record<string, string | undefined>>,
  resources: string,
): AppImageRun {
  const appDir = env.APPDIR ?? "";
  if (!appDir.split("/").some((part) => part.startsWith("appimage_extracted_"))) return "mounted";
  const folder = `${env.TMPDIR ?? "/tmp"}/appimage_extracted_`;
  const exact = appDir.startsWith(folder) && /^[0-9a-f]{32}$/.test(appDir.slice(folder.length));
  return exact && resources.startsWith(`${appDir}/`) ? "extracted" : "unknown";
}

/**
 * What the new AppImage needs in its environment to start the way this one did: the runtime took
 * `--appimage-extract-and-run` out of the arguments, and the variable that does the same is not
 * set by it.
 */
export function relaunchEnv(kind: InstallKind): Record<string, string> {
  return kind.kind === "appimage" && kind.extracted ? { APPIMAGE_EXTRACT_AND_RUN: "1" } : {};
}

/** Where the .deb installs the app's resources. */
export const DEB_RESOURCES = "/opt/MoreCode/resources";

/** The design's table, row by row. */
export function installKind(facts: InstallFacts): InstallKind {
  if (!facts.packaged) {
    return { kind: "unsupported", reason: "this MoreCode is not installed from a package" };
  }
  if (facts.appImage !== undefined && facts.appImage !== "") {
    if (!facts.appImage.startsWith("/")) {
      return { kind: "unsupported", reason: "$APPIMAGE is not an absolute path" };
    }
    if (!facts.appImageFolderWritable) {
      return { kind: "unsupported", reason: "the AppImage's folder is read-only" };
    }
    if (facts.appImageRun === "unknown") {
      return {
        kind: "unsupported",
        reason: "it is not clear whether this AppImage was mounted or unpacked",
      };
    }
    return {
      kind: "appimage",
      file: facts.appImage,
      extracted: facts.appImageRun === "extracted",
    };
  }
  // fpm writes a prerelease's `-` as `~` in the .deb's version.
  const installed = facts.debVersion?.replaceAll("~", "-");
  if (facts.resources === DEB_RESOURCES && installed === facts.version) {
    return facts.pkexec
      ? { kind: "deb" }
      : { kind: "unsupported", reason: "pkexec is not installed" };
  }
  return {
    kind: "unsupported",
    reason: "MoreCode updates itself only as an AppImage or from its .deb",
  };
}

/** electron-updater's manifest for `process.arch`, or null where none is built. */
export function manifestFor(arch: string): string | null {
  if (arch === "x64") return "latest-linux.yml";
  if (arch === "arm64") return "latest-linux-arm64.yml";
  return null;
}

/** What is read of one release of `GET /repos/{owner}/{repo}/releases`. */
export interface Release {
  readonly tag: string;
  readonly draft: boolean;
  readonly prerelease: boolean;
  readonly assets: readonly string[];
}

/** The release list as GitHub answers it. An entry that is not a release is left out. */
export function releasesFrom(body: unknown): Release[] {
  if (!Array.isArray(body)) throw new Error("the release list is not a list");
  return body.flatMap((entry: unknown) => {
    if (typeof entry !== "object" || entry === null) return [];
    const { tag_name, draft, prerelease, assets } = entry as Record<string, unknown>;
    if (typeof tag_name !== "string" || !Array.isArray(assets)) return [];
    const names = assets.flatMap((asset: unknown) => {
      const name = (asset as { name?: unknown } | null)?.name;
      return typeof name === "string" ? [name] : [];
    });
    return [
      { tag: tag_name, draft: draft === true, prerelease: prerelease === true, assets: names },
    ];
  });
}

/** A tag's version: the tag without a leading `v`, if that is semver. */
export function versionOf(tag: string): string | null {
  const version = tag.startsWith("v") ? tag.slice(1) : tag;
  // Strict: no `=` or spaces, and nothing that semver would have to clean.
  return parse(version)?.version === version ? version : null;
}

export interface Wanted {
  /** The running version. */
  readonly running: string;
  readonly channel: Channel;
  /** This architecture's manifest, from `manifestFor`. */
  readonly manifest: string;
}

export interface Choice {
  readonly tag: string;
  readonly version: string;
}

/**
 * The update, if there is one: the highest release the channel allows, when it is strictly above
 * the running version. Stable allows releases that are not prereleases, Nightly allows them all.
 */
export function choose(releases: readonly Release[], wanted: Wanted): Choice | null {
  let best: Choice | null = null;
  for (const release of releases) {
    const version = versionOf(release.tag);
    if (version === null || release.draft || !release.assets.includes(wanted.manifest)) continue;
    if (wanted.channel === "stable" && (release.prerelease || version.includes("-"))) continue;
    if (best === null || compare(version, best.version) > 0) {
      best = { tag: release.tag, version };
    }
  }
  return best !== null && gt(best.version, wanted.running) ? best : null;
}
