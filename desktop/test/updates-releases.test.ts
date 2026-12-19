/** Which kind of install, which manifest, and the channel rule over the release list. */
import fc from "fast-check";
import { compare, gt, prerelease } from "semver";
import { describe, expect, it } from "vitest";
import type { Channel } from "../src/bridge.ts";
import {
  appImageRun,
  type Choice,
  choose,
  DEB_RESOURCES,
  type InstallFacts,
  installKind,
  manifestFor,
  NIGHTLY_HEADING,
  type Release,
  relaunchEnv,
  releaseNotes,
  releasesFrom,
  versionOf,
} from "../src/updates/releases.ts";
import { observeInstall } from "../src/updates/updater.ts";

const MANIFEST = "latest-linux.yml";

const release = (tag: string, extra: Partial<Release> = {}): Release => ({
  tag,
  draft: false,
  prerelease: tag.includes("-"),
  assets: [`MoreCode-${tag}-x86_64.AppImage`, MANIFEST, "latest-linux-arm64.yml"],
  body: "",
  publishedAt: null,
  ...extra,
});

const pick = (running: string, channel: Channel, tags: (string | Release)[]) =>
  choose(
    tags.map((tag) => (typeof tag === "string" ? release(tag) : tag)),
    { running, channel, manifest: MANIFEST },
  )?.version ?? null;

describe("which kind of install", () => {
  const facts: InstallFacts = {
    packaged: true,
    appImage: undefined,
    appImageFolderWritable: false,
    appImageRun: "mounted",
    resources: "/tmp/.mount_MoreCoXYZ/resources",
    debVersion: null,
    pkexec: true,
    version: "0.2.0",
  };

  it("follows the design's table, row by row", () => {
    const rows: [Partial<InstallFacts>, string][] = [
      [{ packaged: false, appImage: "/home/u/MoreCode.AppImage" }, "unsupported"],
      [{ appImage: "/home/u/Apps/MoreCode.AppImage", appImageFolderWritable: true }, "appimage"],
      [{ appImage: "/opt/MoreCode.AppImage", appImageFolderWritable: false }, "unsupported"],
      [{ appImage: "MoreCode.AppImage", appImageFolderWritable: true }, "unsupported"],
      [
        {
          appImage: "/home/u/MoreCode.AppImage",
          appImageFolderWritable: true,
          appImageRun: "extracted",
        },
        "appimage",
      ],
      [
        {
          appImage: "/home/u/MoreCode.AppImage",
          appImageFolderWritable: true,
          appImageRun: "unknown",
        },
        "unsupported",
      ],
      [{ resources: DEB_RESOURCES, debVersion: "0.2.0" }, "deb"],
      [{ resources: DEB_RESOURCES, debVersion: "0.2.0", pkexec: false }, "unsupported"],
      [{ resources: DEB_RESOURCES, debVersion: "0.1.1" }, "unsupported"],
      [{ resources: DEB_RESOURCES, debVersion: null }, "unsupported"],
      // An extracted AppImage run from its AppRun: no $APPIMAGE.
      [{}, "unsupported"],
    ];
    for (const [given, kind] of rows) {
      expect(installKind({ ...facts, ...given }).kind, JSON.stringify(given)).toBe(kind);
    }
  });

  it("says why it cannot update", () => {
    expect(installKind({ ...facts, appImage: "/opt/MoreCode.AppImage" })).toEqual({
      kind: "unsupported",
      reason: "the AppImage's folder is read-only",
    });
    expect(
      installKind({ ...facts, resources: DEB_RESOURCES, debVersion: "0.2.0", pkexec: false }),
    ).toEqual({ kind: "unsupported", reason: "pkexec is not installed" });
    const appImage = "/home/u/Apps/MoreCode-0.2.0-x86_64.AppImage";
    expect(installKind({ ...facts, appImage, appImageFolderWritable: true })).toEqual({
      kind: "appimage",
      file: appImage,
      extracted: false,
    });
  });

  it("says whether the AppImage was run unpacked, which decides how the new one starts", () => {
    const appImage = "/home/u/Apps/MoreCode-0.2.0-x86_64.AppImage";
    const given = { ...facts, appImage, appImageFolderWritable: true };
    expect(installKind({ ...given, appImageRun: "mounted" })).toEqual({
      kind: "appimage",
      file: appImage,
      extracted: false,
    });
    expect(installKind({ ...given, appImageRun: "extracted" })).toEqual({
      kind: "appimage",
      file: appImage,
      extracted: true,
    });
    expect(installKind({ ...given, appImageRun: "unknown" })).toEqual({
      kind: "unsupported",
      reason: "it is not clear whether this AppImage was mounted or unpacked",
    });
    // A read-only folder is the first reason, whichever way it was started.
    expect(
      installKind({ ...given, appImageFolderWritable: false, appImageRun: "unknown" }),
    ).toEqual({
      kind: "unsupported",
      reason: "the AppImage's folder is read-only",
    });
  });

  it("reads a prerelease's .deb version, which fpm writes with a ~", () => {
    const nightly = { ...facts, version: "0.2.0-nightly.20261211", resources: DEB_RESOURCES };
    expect(installKind({ ...nightly, debVersion: "0.2.0~nightly.20261211" }).kind).toBe("deb");
  });
});

const HASH = "0123456789abcdef0123456789abcdef";

describe("how the AppImage's runtime started the app", () => {
  const unpacked = `/tmp/appimage_extracted_${HASH}`;

  it("tells a mount from an unpacked image by what the runtime sets", () => {
    const rows: [Record<string, string>, string, string][] = [
      // A mount, as the runtime makes it.
      [{ APPDIR: "/tmp/.mount_MoreCoXYZ123" }, "/tmp/.mount_MoreCoXYZ123/resources", "mounted"],
      [{}, "/opt/MoreCode/resources", "mounted"],
      // --appimage-extract-and-run (or APPIMAGE_EXTRACT_AND_RUN=1): $TMPDIR, else /tmp.
      [{ APPDIR: unpacked }, `${unpacked}/resources`, "extracted"],
      [{ APPDIR: unpacked, APPIMAGE_EXTRACT_AND_RUN: "1" }, `${unpacked}/resources`, "extracted"],
      [
        { APPDIR: `/var/tmp/u/appimage_extracted_${HASH}`, TMPDIR: "/var/tmp/u" },
        `/var/tmp/u/appimage_extracted_${HASH}/resources`,
        "extracted",
      ],
      // Named like an unpacked image, but not what the runtime makes: not guessed at.
      [{ APPDIR: unpacked, TMPDIR: "/var/tmp" }, `${unpacked}/resources`, "unknown"],
      [
        { APPDIR: `/home/u/appimage_extracted_${HASH}` },
        `/home/u/appimage_extracted_${HASH}/resources`,
        "unknown",
      ],
      [
        { APPDIR: "/tmp/appimage_extracted_abc" },
        "/tmp/appimage_extracted_abc/resources",
        "unknown",
      ],
      [{ APPDIR: `${unpacked}/x` }, `${unpacked}/x/resources`, "unknown"],
      // The folder is not where this app's resources are: another AppImage's variables, inherited.
      [{ APPDIR: unpacked }, "/opt/MoreCode/resources", "unknown"],
      [{ APPDIR: unpacked }, `${unpacked}2/resources`, "unknown"],
    ];
    for (const [env, resources, run] of rows) {
      expect(appImageRun(env, resources), JSON.stringify(env)).toBe(run);
    }
  });

  it("is extracted exactly when $APPDIR is the runtime's folder under $TMPDIR, whatever that is", () => {
    const folder = fc.stringMatching(/^\/[a-z0-9._-]+(\/[a-z0-9._-]+){0,3}$/);
    const hash = fc.stringMatching(/^[0-9a-f]{32}$/);
    fc.assert(
      fc.property(folder, hash, (tmp, md5) => {
        const appDir = `${tmp}/appimage_extracted_${md5}`;
        const env = { APPDIR: appDir, TMPDIR: tmp };
        expect(appImageRun(env, `${appDir}/resources`)).toBe("extracted");
        // The same folder, with another $TMPDIR in the environment: not what the runtime made.
        expect(appImageRun({ ...env, TMPDIR: `${tmp}/other` }, `${appDir}/resources`)).toBe(
          "unknown",
        );
      }),
    );
  });

  it("is never extracted for a mount, whatever follows its name", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Za-z0-9]{0,24}$/), (suffix) => {
        const appDir = `/tmp/.mount_${suffix}`;
        expect(appImageRun({ APPDIR: appDir }, `${appDir}/resources`)).toBe("mounted");
      }),
    );
  });

  it("is what the shell observes of itself", () => {
    const observed = (env: Record<string, string>, resources: string) =>
      observeInstall({ env, packaged: true, resources, version: "0.2.0" }).appImageRun;
    expect(
      observed({ APPIMAGE: "/tmp/a.AppImage", APPDIR: unpacked }, `${unpacked}/resources`),
    ).toBe("extracted");
    expect(
      observed({ APPIMAGE: "/tmp/a.AppImage", APPDIR: "/tmp/.mount_x" }, "/tmp/.mount_x/resources"),
    ).toBe("mounted");
  });

  it("asks the new AppImage to start unpacked only when this one did", () => {
    const file = "/home/u/Apps/MoreCode-0.2.0-x86_64.AppImage";
    expect(relaunchEnv({ kind: "appimage", file, extracted: true })).toEqual({
      APPIMAGE_EXTRACT_AND_RUN: "1",
    });
    expect(relaunchEnv({ kind: "appimage", file, extracted: false })).toEqual({});
    expect(relaunchEnv({ kind: "deb" })).toEqual({});
    expect(relaunchEnv({ kind: "unsupported", reason: "x" })).toEqual({});
  });
});

describe("the manifest", () => {
  it("is electron-updater's name for the architecture", () => {
    expect(manifestFor("x64")).toBe("latest-linux.yml");
    expect(manifestFor("arm64")).toBe("latest-linux-arm64.yml");
    expect(manifestFor("ia32")).toBeNull();
    expect(manifestFor("riscv64")).toBeNull();
  });
});

/** The block `scripts/release.py` (`install_notes`) puts under every release's notes, shortened. */
const INSTALL = `## Install

**Ubuntu, Debian and other systems with \`apt\`**: download \`MoreCode-0.8.0-amd64.deb\` and run

\`\`\`sh
sudo apt install ./MoreCode-0.8.0-amd64.deb
\`\`\`

[Install guide: the \`morecode\` command, no FUSE and updates](https://github.com/anydagorg/morecode#install)
`;

describe("the release notes", () => {
  it("are a release's changelog section, cut before the Install block", () => {
    const section =
      "### Features\n\n- **ui:** the update card (#482)\n- **content:** lessons in parts";
    expect(releaseNotes(`${section}\n\n${INSTALL}`)).toBe(section);
    expect(releaseNotes(`${section}\r\n\r\n${INSTALL.replaceAll("\n", "\r\n")}`)).toBe(section);
    expect(releaseNotes(section)).toBe(section);
    expect(releaseNotes(INSTALL)).toBe("");
    expect(releaseNotes("")).toBe("");
  });

  it("end only at the Install heading itself", () => {
    const body = "- Install the AppImage once\n- ## Install is not a line of its own here";
    expect(releaseNotes(body)).toBe(body);
    expect(releaseNotes(`### Installing\n\n- one\n\n${INSTALL}`)).toBe("### Installing\n\n- one");
  });

  it("of a nightly are its commits, under their heading", () => {
    const sha = "0123456789abcdef0123456789abcdef01234567";
    const body = `A build of \`develop\` at \`${sha}\`. Not a release.\n\n- fix: late (#4)\n- chore: tidy (#3)\n\n${INSTALL}`;
    expect(releaseNotes(body)).toBe(
      `### ${NIGHTLY_HEADING}\n\n- fix: late (#4)\n- chore: tidy (#3)`,
    );
    expect(NIGHTLY_HEADING).toBe("Changes since the last nightly");
    // The first nightly after a release with nothing new, or a body with no commits.
    expect(releaseNotes(`A build of \`develop\` at \`${sha}\`. Not a release.\n\n${INSTALL}`)).toBe(
      "",
    );
  });

  it("are chosen with their release", () => {
    const releases = [
      release("v0.8.0", { body: `- new\n\n${INSTALL}`, publishedAt: "2026-12-19T03:43:00Z" }),
      release("v0.7.0", { body: "- old" }),
    ];
    expect(choose(releases, { running: "0.7.0", channel: "stable", manifest: MANIFEST })).toEqual({
      tag: "v0.8.0",
      version: "0.8.0",
      notes: "- new",
      publishedAt: "2026-12-19T03:43:00Z",
    });
  });
});

describe("the release list", () => {
  it("reads GitHub's answer and leaves out what is not a release", () => {
    const body = [
      {
        tag_name: "v0.2.0",
        draft: false,
        prerelease: false,
        assets: [{ name: MANIFEST }, {}],
        body: "### Features\n\n- one",
        published_at: "2026-12-19T03:43:00Z",
      },
      { tag_name: 7, assets: [] },
      null,
      { tag_name: "v0.1.0" },
      {
        tag_name: "0.3.0-nightly.20261220",
        prerelease: true,
        assets: [{ name: 1 }],
        body: null,
        published_at: "yesterday",
      },
    ];
    expect(releasesFrom(body)).toEqual([
      {
        tag: "v0.2.0",
        draft: false,
        prerelease: false,
        assets: [MANIFEST],
        body: "### Features\n\n- one",
        publishedAt: "2026-12-19T03:43:00Z",
      },
      {
        tag: "0.3.0-nightly.20261220",
        draft: false,
        prerelease: true,
        assets: [],
        body: "",
        publishedAt: null,
      },
    ]);
    expect(() => releasesFrom({ message: "API rate limit exceeded" })).toThrow("not a list");
  });

  it("takes semver tags with or without a v, and nothing else", () => {
    expect(versionOf("v0.2.0")).toBe("0.2.0");
    expect(versionOf("0.2.0-nightly.20261211")).toBe("0.2.0-nightly.20261211");
    expect(versionOf("v0.3.0-rc.1")).toBe("0.3.0-rc.1");
    for (const tag of ["latest", "v1", "v1.2", "vv1.2.3", "=1.2.3", "1.2.3+build", " 1.2.3", ""]) {
      expect(versionOf(tag), tag).toBeNull();
    }
  });
});

describe("the channel rule", () => {
  it("offers what the design's examples offer, with 0.2.0 on Nightly", () => {
    expect(pick("0.2.0", "nightly", ["v0.2.0", "0.3.0-nightly.20261220"])).toBe(
      "0.3.0-nightly.20261220",
    );
    expect(pick("0.2.0", "nightly", ["v0.2.0", "v0.2.1", "0.3.0-nightly.20261220"])).toBe(
      "0.3.0-nightly.20261220",
    );
    // `nightly` sorts before `rc`.
    expect(pick("0.2.0", "nightly", ["v0.3.0-rc.1", "0.3.0-nightly.20261222"])).toBe("0.3.0-rc.1");
  });

  it("offers a nightly user who goes back to Stable nothing until a higher stable", () => {
    const running = "0.3.0-nightly.20261220";
    expect(pick(running, "stable", ["v0.2.0", "v0.2.1", "0.3.0-nightly.20261222"])).toBeNull();
    expect(pick(running, "stable", ["v0.2.1", "v0.3.0-rc.1"])).toBeNull();
    expect(pick(running, "stable", ["v0.2.1", "v0.3.0"])).toBe("0.3.0");
  });

  it("offers Stable only releases that are not prereleases", () => {
    expect(pick("0.2.0", "stable", ["v0.2.1", "v0.3.0-rc.1", "0.3.0-nightly.20261220"])).toBe(
      "0.2.1",
    );
    // Marked a prerelease on GitHub, with a plain version.
    expect(pick("0.2.0", "stable", [release("v0.2.2", { prerelease: true }), "v0.2.1"])).toBe(
      "0.2.1",
    );
  });

  it("leaves out drafts, releases without this architecture's manifest, and 0.1.x", () => {
    const noManifest = release("v0.2.2", { assets: ["MoreCode-0.2.2-x86_64.AppImage"] });
    expect(pick("0.1.1", "stable", [release("v0.2.3", { draft: true }), noManifest])).toBeNull();
    expect(pick("0.1.0", "stable", [release("v0.1.1", { assets: [] }), "v0.2.0"])).toBe("0.2.0");
  });

  it("never offers the running version or a lower one", () => {
    expect(pick("0.2.0", "stable", ["v0.2.0", "v0.1.1"])).toBeNull();
    expect(pick("0.3.0", "nightly", ["0.3.0-nightly.20261222", "v0.3.0-rc.1"])).toBeNull();
    expect(pick("0.3.0-rc.1", "nightly", ["0.3.0-nightly.20261222"])).toBeNull();
  });

  it("orders nightlies of one day by their counter", () => {
    expect(
      pick("0.2.0", "nightly", [
        "0.3.0-nightly.20261220.2",
        "0.3.0-nightly.20261220.10",
        "0.3.0-nightly.20261220",
      ]),
    ).toBe("0.3.0-nightly.20261220.10");
  });
});

const versions = fc
  .tuple(
    fc.integer({ min: 0, max: 3 }),
    fc.integer({ min: 0, max: 3 }),
    fc.integer({ min: 0, max: 3 }),
    fc.oneof(
      fc.constant(""),
      fc.integer({ min: 1, max: 3 }).map((n) => `-rc.${n}`),
      fc.integer({ min: 20261201, max: 20261231 }).map((day) => `-nightly.${day}`),
    ),
  )
  .map(([major, minor, patch, pre]) => `${major}.${minor}.${patch}${pre}`);

const releases = fc.array(
  fc.record({
    version: versions,
    v: fc.boolean(),
    draft: fc.boolean(),
    marked: fc.boolean(),
    manifest: fc.constantFrom(MANIFEST, "latest-linux-arm64.yml", null),
  }),
  { maxLength: 12 },
);

describe("the channel rule, for any release list", () => {
  const build = (
    list: {
      version: string;
      v: boolean;
      draft: boolean;
      marked: boolean;
      manifest: string | null;
    }[],
  ): Release[] =>
    list.map(({ version, v, draft, marked, manifest }) => ({
      tag: `${v ? "v" : ""}${version}`,
      draft,
      // A version with a `-` is always marked a prerelease; a plain one may be marked too.
      prerelease: version.includes("-") || marked,
      assets: manifest ? [manifest] : [],
      body: "",
      publishedAt: null,
    }));

  const allowed = (r: Release, channel: Channel) => {
    const version = versionOf(r.tag);
    return (
      version !== null &&
      !r.draft &&
      r.assets.includes(MANIFEST) &&
      (channel === "nightly" || (!r.prerelease && prerelease(version) === null))
    );
  };

  it("never picks a version at or below the running one", () => {
    fc.assert(
      fc.property(
        versions,
        releases,
        fc.constantFrom<Channel>("stable", "nightly"),
        (running, list, channel) => {
          const choice = choose(build(list), { running, channel, manifest: MANIFEST });
          if (choice) expect(gt(choice.version, running)).toBe(true);
        },
      ),
    );
  });

  it("never picks a prerelease on Stable, a draft, or a release without the manifest", () => {
    fc.assert(
      fc.property(
        versions,
        releases,
        fc.constantFrom<Channel>("stable", "nightly"),
        (running, list, channel) => {
          const built = build(list);
          const choice = choose(built, { running, channel, manifest: MANIFEST });
          if (!choice) return;
          // Two releases may share a tag (seed 917099889): the pick is right if one of them is allowed.
          expect(built.some((r) => r.tag === choice.tag && allowed(r, channel))).toBe(true);
          if (channel === "stable") expect(prerelease(choice.version)).toBeNull();
        },
      ),
      {
        examples: [
          [
            "0.0.0-rc.1",
            [
              { version: "2.0.2", v: true, draft: false, marked: false, manifest: null },
              { version: "2.0.2", v: true, draft: false, marked: false, manifest: MANIFEST },
            ],
            "stable",
          ],
        ],
      },
    );
  });

  it("picks the highest allowed version, if it is above the running one", () => {
    fc.assert(
      fc.property(
        versions,
        releases,
        fc.constantFrom<Channel>("stable", "nightly"),
        (running, list, channel) => {
          const built = build(list);
          const choice = choose(built, { running, channel, manifest: MANIFEST });
          const candidates = built
            .filter((r) => allowed(r, channel))
            .map((r) => versionOf(r.tag) as string)
            .sort(compare);
          const highest = candidates.at(-1);
          expect(choice?.version ?? null).toBe(highest && gt(highest, running) ? highest : null);
        },
      ),
    );
  });

  it("gives Nightly at least what Stable gets", () => {
    fc.assert(
      fc.property(versions, releases, (running, list) => {
        const built = build(list);
        const stable: Choice | null = choose(built, {
          running,
          channel: "stable",
          manifest: MANIFEST,
        });
        const nightly = choose(built, { running, channel: "nightly", manifest: MANIFEST });
        if (stable) {
          expect(nightly).not.toBeNull();
          expect(compare(nightly?.version ?? "0.0.0", stable.version)).toBeGreaterThanOrEqual(0);
        }
      }),
    );
  });
});
