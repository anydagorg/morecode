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
  | { readonly kind: "appimage"; readonly file: string }
  | { readonly kind: "deb" }
  | { readonly kind: "unsupported"; readonly reason: string };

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
    return facts.appImageFolderWritable
      ? { kind: "appimage", file: facts.appImage }
      : { kind: "unsupported", reason: "the AppImage's folder is read-only" };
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
