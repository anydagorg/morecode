//! Which layers work on this machine, found by trying each one, with the reason when one does not.

use std::fmt;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rustix::thread::CapabilitySet;

use super::bwrap::Bwrap;
use super::cgroup::Systemd;
use super::{Ending, Job, Limits, Sandbox};

/// One isolation layer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Layer {
    /// Namespaces and a read-only filesystem with `/box` the only writable path.
    Bubblewrap,
    /// Memory and task limits, the counters and, where `cpu` is delegated, one core, from a
    /// delegated cgroup v2 scope.
    Cgroup,
    /// CPU seconds, file size and no core dumps.
    Rlimits,
    /// A uid of its own for each run, when the server is in a container and may switch uid.
    SeparateUid,
}

impl Layer {
    pub const ALL: [Layer; 4] = [
        Layer::Bubblewrap,
        Layer::Cgroup,
        Layer::Rlimits,
        Layer::SeparateUid,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Layer::Bubblewrap => "bubblewrap",
            Layer::Cgroup => "cgroup v2",
            Layer::Rlimits => "rlimits",
            Layer::SeparateUid => "separate uid",
        }
    }
}

/// Whether one layer works here, and why or why not.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LayerStatus {
    pub layer: Layer,
    pub available: bool,
    pub detail: String,
    /// What an available layer goes without here, named in the sandbox's mode too.
    pub lacks: Option<&'static str>,
    /// What can be done about a missing layer, or why nothing can, printed after the layers.
    pub hint: Option<String>,
}

/// How well the sandbox isolates, from the layers that work.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Level {
    /// bubblewrap, the cgroup and rlimits.
    Full,
    /// The container is the sandbox, and each run gets its own uid and rlimits.
    Container,
    /// Missing a layer, possibly rlimits alone: the server must warn that it is degraded.
    Degraded,
}

/// What [`Sandbox::detect`] found: every layer, in [`Layer::ALL`] order.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Detection {
    pub layers: Vec<LayerStatus>,
}

impl Detection {
    pub fn layer(&self, layer: Layer) -> &LayerStatus {
        self.layers
            .iter()
            .find(|status| status.layer == layer)
            .expect("every layer is reported")
    }

    pub fn available(&self, layer: Layer) -> bool {
        self.layer(layer).available
    }

    /// Derived from what [`Sandbox::run`] applies: a uid of its own only without the cgroup.
    pub fn level(&self) -> Level {
        if self.available(Layer::Bubblewrap) && self.available(Layer::Cgroup) {
            Level::Full
        } else if self.available(Layer::SeparateUid) && !self.available(Layer::Cgroup) {
            Level::Container
        } else {
            Level::Degraded
        }
    }

    pub(super) fn disable(&mut self, layer: Layer) {
        for status in &mut self.layers {
            if status.layer == layer && status.available {
                status.available = false;
                status.detail = "turned off for this sandbox".into();
                status.lacks = None;
            }
        }
    }
}

impl fmt::Display for Detection {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let level = match self.level() {
            Level::Full => "full",
            Level::Container => {
                "container: each run gets its own uid; submitted code shares the container's \
                 network and can reach whatever the container can"
            }
            Level::Degraded => {
                "DEGRADED: submitted code is not fully isolated; it may read what this user can \
                 (files, other processes' environments) and reach local sockets"
            }
        };
        write!(f, "sandbox: {level}")?;
        for lacks in self.layers.iter().filter_map(|status| status.lacks) {
            write!(f, "; {lacks}")?;
        }
        writeln!(f)?;
        for status in &self.layers {
            let mark = if status.available { "yes" } else { "no " };
            writeln!(f, "  {:<13} {mark}  {}", status.layer.name(), status.detail)?;
        }
        for hint in self.layers.iter().filter_map(|status| status.hint.as_ref()) {
            writeln!(f, "hint: {hint}")?;
        }
        Ok(())
    }
}

pub(super) fn detect() -> Sandbox {
    super::clean_stale_runs(&std::env::temp_dir());
    let mut sandbox = Sandbox {
        bwrap: None,
        systemd: None,
        separate_uid: false,
        detection: Detection { layers: Vec::new() },
    };
    let rlimits_only = sandbox.clone();

    let bubblewrap = match Bwrap::find() {
        Ok(bwrap) => {
            let alone = Sandbox {
                bwrap: Some(bwrap.clone()),
                ..rlimits_only.clone()
            };
            match smoke(&alone) {
                Ok(()) => {
                    let detail = format!("{}, user namespaces allowed", bwrap.version);
                    sandbox.bwrap = Some(bwrap);
                    status(Layer::Bubblewrap, true, detail)
                }
                Err(said) => userns_status(&said),
            }
        }
        Err(reason) => status(Layer::Bubblewrap, false, reason),
    };

    let cgroup = match systemd() {
        Ok(systemd) => {
            let alone = Sandbox {
                systemd: Some(systemd.clone()),
                ..rlimits_only.clone()
            };
            match smoke_cgroup(&alone) {
                Ok(cpu) => {
                    sandbox.systemd = Some(systemd);
                    cgroup_status(cpu)
                }
                Err(said) => status(Layer::Cgroup, false, format!("the scope failed: {said}")),
            }
        }
        Err(reason) => status(Layer::Cgroup, false, reason),
    };

    let rlimits = status(
        Layer::Rlimits,
        true,
        "CPU seconds, file size and no core dumps".into(),
    );

    let may_switch = may_switch_uid();
    let container = ["/.dockerenv", "/run/.containerenv"]
        .iter()
        .any(|marker| Path::new(marker).exists());
    let separate_uid = if may_switch && container {
        let alone = Sandbox {
            separate_uid: true,
            bwrap: sandbox.bwrap.clone(),
            ..rlimits_only.clone()
        };
        match smoke_uid(&alone) {
            Ok(()) => {
                sandbox.separate_uid = true;
                let mut detail = format!(
                    "in a container: runs take uids {}-{}",
                    super::FIRST_RUN_UID,
                    super::FIRST_RUN_UID + super::RUN_UIDS - 1
                );
                if sandbox.systemd.is_some() {
                    detail
                        .push_str(", but not with the cgroup, whose scope keeps the server's uid");
                }
                status(Layer::SeparateUid, true, detail)
            }
            Err(said) => status(
                Layer::SeparateUid,
                false,
                format!("in a container, but a run could not take its uid: {said}"),
            ),
        }
    } else {
        let why = if may_switch {
            "not in a container"
        } else {
            "the server is not root and lacks those capabilities"
        };
        status(
            Layer::SeparateUid,
            false,
            format!(
                "only in a container, for root or CAP_SETUID, CAP_SETGID, CAP_CHOWN and CAP_KILL \
                 ({why})"
            ),
        )
    };

    sandbox.detection.layers = vec![bubblewrap, cgroup, rlimits, separate_uid];
    sandbox
}

fn status(layer: Layer, available: bool, detail: String) -> LayerStatus {
    LayerStatus {
        layer,
        available,
        detail,
        lacks: None,
        hint: None,
    }
}

/// The working cgroup layer, with or without the `cpu` controller.
fn cgroup_status(cpu: bool) -> LayerStatus {
    if cpu {
        let detail = "systemd-run --user scope with cpu, memory and pids delegated";
        return status(Layer::Cgroup, true, detail.into());
    }
    let detail = "systemd-run --user scope with memory and pids delegated, but not cpu";
    LayerStatus {
        lacks: Some(
            "no cpu controller, so the cgroup does not hold a run to one core (its CPU time is \
             still limited)",
        ),
        ..status(Layer::Cgroup, true, detail.into())
    }
}

/// Whether the server may give a run a uid of its own: it is root, or it holds the capabilities
/// to switch to the uid, give it the run's folder and kill what it started. The smoke run then
/// proves it.
fn may_switch_uid() -> bool {
    let needed =
        CapabilitySet::SETUID | CapabilitySet::SETGID | CapabilitySet::CHOWN | CapabilitySet::KILL;
    rustix::process::geteuid().is_root()
        || rustix::thread::capabilities(None).is_ok_and(|held| held.effective.contains(needed))
}

fn systemd() -> Result<Systemd, String> {
    if !Path::new("/sys/fs/cgroup/cgroup.controllers").exists() {
        return Err("cgroup v2 is not mounted at /sys/fs/cgroup".into());
    }
    let path = super::which("systemd-run").ok_or("systemd-run is not installed")?;
    Ok(Systemd::new(path))
}

/// Runs a trivial job through `sandbox`; the error is what went wrong, in a line.
fn smoke(sandbox: &Sandbox) -> Result<(), String> {
    smoke_with(sandbox, "exit 0").map(drop)
}

/// Runs a job through the cgroup layer that reads the controllers of the cgroup it is in: whether
/// `cpu` is one of them.
fn smoke_cgroup(sandbox: &Sandbox) -> Result<bool, String> {
    let said = smoke_with(
        sandbox,
        r#"read -r own < /proc/self/cgroup &&
           read -r controllers < "/sys/fs/cgroup${own#0::}/cgroup.controllers" &&
           echo "$controllers""#,
    )?;
    Ok(said.split_whitespace().any(|c| c == "cpu"))
}

/// Runs a job that succeeds only if neither its real nor its effective uid is root.
fn smoke_uid(sandbox: &Sandbox) -> Result<(), String> {
    smoke_with(
        sandbox,
        r#"exec < /proc/self/status
           while read -r key real effective _; do
             if [ "$key" = Uid: ]; then [ "$real" != 0 ] && [ "$effective" != 0 ]; exit; fi
           done
           exit 1"#,
    )
    .map(drop)
}

/// Runs `script` through `sandbox`; what it printed, when it succeeds.
fn smoke_with(sandbox: &Sandbox, script: &str) -> Result<String, String> {
    let limits = Limits {
        memory: 64 << 20,
        cpu_time: Duration::from_secs(2),
        wall_time: Duration::from_secs(10),
        ..Limits::default()
    };
    let job = Job::new("/bin/sh").args(["-c", script]).limits(limits);
    match sandbox.run(&job) {
        Ok(outcome) if outcome.ending == Ending::Exited(0) => {
            Ok(String::from_utf8_lossy(&outcome.stdout.bytes).into_owned())
        }
        Ok(outcome) => {
            let said = String::from_utf8_lossy(&outcome.stderr.bytes);
            Err(format!("{:?}: {}", outcome.ending, first_line(&said)))
        }
        Err(error) => Err(first_line(&error.to_string()).to_owned()),
    }
}

fn first_line(text: &str) -> &str {
    text.trim().lines().next().unwrap_or("no output")
}

/// Why bubblewrap could not make its namespaces, naming the setting that forbids it and, when it
/// is AppArmor's, what an administrator can do about it.
fn userns_status(said: &str) -> LayerStatus {
    let sysctl = |name: &str| {
        fs::read_to_string(Path::new("/proc/sys").join(name))
            .ok()
            .map(|value| value.trim().to_owned())
    };
    let setting = if sysctl("kernel/apparmor_restrict_unprivileged_userns").as_deref() == Some("1")
    {
        let exe = std::env::current_exe().ok();
        let appdir = std::env::var_os("APPDIR").map(PathBuf::from);
        let label = [
            "/proc/self/attr/apparmor/current",
            "/proc/self/attr/current",
        ]
        .iter()
        .find_map(|path| fs::read_to_string(path).ok());
        let (detail, hint) = apparmor(exe.as_deref(), appdir.as_deref(), label.as_deref());
        return LayerStatus {
            hint: Some(hint),
            ..status(Layer::Bubblewrap, false, format!("{detail}: {said}"))
        };
    } else if sysctl("kernel/unprivileged_userns_clone").as_deref() == Some("0") {
        "unprivileged user namespaces are off (kernel.unprivileged_userns_clone = 0)"
    } else if sysctl("user/max_user_namespaces").as_deref() == Some("0") {
        "user namespaces are off (user.max_user_namespaces = 0)"
    } else {
        "bubblewrap failed"
    };
    status(Layer::Bubblewrap, false, format!("{setting}: {said}"))
}

/// Where the .deb installs the server, which its AppArmor profile `morecode-server` names
/// (`desktop/packaging/apparmor-profile.tpl`).
const DEB_SERVER: &str = "/opt/MoreCode/resources/morecode";
/// The file of the .deb's profiles, the app's and the server's.
const DEB_PROFILES: &str = "/etc/apparmor.d/morecode-desktop";

/// Why AppArmor refuses this server user namespaces, and the hint: `exe` is the server's binary,
/// `appdir` the AppImage's mount when it runs from one (`$APPDIR`), `label` its AppArmor label.
///
/// AppArmor allows them only to a program that a profile names by its path, so a profile is sound
/// only for a path no user can write. The .deb's server has one; the AppImage's runs from a mount
/// whose path any user can make, so no profile can allow it alone.
fn apparmor(exe: Option<&Path>, appdir: Option<&Path>, label: Option<&str>) -> (String, String) {
    let label = label.map(|label| label.trim_end_matches(['\0', '\n']).trim());
    let mut detail = "AppArmor restricts unprivileged user namespaces \
                      (kernel.apparmor_restrict_unprivileged_userns = 1)"
        .to_owned();
    if let Some(exe) = exe {
        detail.push_str(&format!(" and no profile allows them to {}", exe.display()));
    }
    if let Some(label) = label {
        detail.push_str(&format!(" (AppArmor label: {label})"));
    }
    let unconfined = label.is_none_or(|label| label == "unconfined");
    let hint = match (exe, appdir) {
        (Some(exe), _) if exe == Path::new(DEB_SERVER) && unconfined => format!(
            "the .deb's profile for its server, morecode-server in {DEB_PROFILES}, is not \
             loaded; an administrator can load it with: sudo apparmor_parser -r {DEB_PROFILES}"
        ),
        (Some(exe), Some(appdir)) if exe.starts_with(appdir) => format!(
            "this is the AppImage, whose server runs from {}, a temporary path that any user \
             can create. A profile names a program by its path, so one for this path would \
             let any program put there make namespaces too: nothing can allow the AppImage \
             alone, and its sandbox stays degraded here. The .deb allows its own server, \
             installed where only root can write: use it on this system",
            appdir.display()
        ),
        _ if !unconfined => format!(
            "this server runs under the AppArmor profile {}, which does not allow user \
             namespaces",
            label.unwrap_or_default()
        ),
        _ => format!(
            "AppArmor allows user namespaces only to a program a profile names by its path, \
             which is sound only for a path no user can write; the .deb installs such a profile \
             for its server, {DEB_SERVER}"
        ),
    };
    (detail, hint)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn detection(cpu: bool) -> Detection {
        Detection {
            layers: vec![
                status(Layer::Bubblewrap, true, "bubblewrap".into()),
                cgroup_status(cpu),
                status(Layer::Rlimits, true, "rlimits".into()),
                status(Layer::SeparateUid, false, "not in a container".into()),
            ],
        }
    }

    #[test]
    fn a_missing_cpu_controller_is_named_in_the_mode_and_the_layer() {
        let without = detection(false);
        assert_eq!(without.level(), Level::Full);
        let report = without.to_string();
        let mode = report.lines().next().unwrap();
        assert!(
            mode.starts_with("sandbox: full; no cpu controller"),
            "{mode}"
        );
        let layer = &without.layer(Layer::Cgroup).detail;
        assert!(layer.ends_with("but not cpu"), "{layer}");

        let with = detection(true).to_string();
        assert_eq!(with.lines().next(), Some("sandbox: full"));
    }

    #[test]
    fn a_layer_turned_off_lacks_nothing() {
        let mut detection = detection(false);
        detection.disable(Layer::Cgroup);
        let report = detection.to_string();
        assert!(!report.contains("cpu controller"), "{report}");
    }

    fn restricted(exe: &str, appdir: Option<&str>, label: &str) -> (String, String) {
        apparmor(
            Some(Path::new(exe)),
            appdir.map(Path::new),
            Some(&format!("{label}\n")),
        )
    }

    #[test]
    fn the_debs_server_without_its_profile_is_told_how_to_load_it() {
        let (detail, hint) = restricted(DEB_SERVER, None, "unconfined");
        assert!(detail.contains(DEB_SERVER), "{detail}");
        assert!(detail.ends_with("(AppArmor label: unconfined)"), "{detail}");
        assert!(
            hint.ends_with("sudo apparmor_parser -r /etc/apparmor.d/morecode-desktop"),
            "{hint}"
        );

        // Under its profile, loading it again would change nothing.
        let (_, hint) = restricted(DEB_SERVER, None, "morecode-server (unconfined)");
        assert!(!hint.contains("apparmor_parser"), "{hint}");
        assert!(hint.contains("morecode-server (unconfined)"), "{hint}");
    }

    #[test]
    fn the_appimage_is_told_why_nothing_can_allow_it_and_what_to_use() {
        for appdir in [
            "/tmp/.mount_MoreCoAbC123",
            "/tmp/appimage_extracted_0123abcd",
        ] {
            let exe = format!("{appdir}/resources/morecode");
            let (detail, hint) = restricted(&exe, Some(appdir), "unconfined");
            assert!(detail.contains(&exe), "{detail}");
            assert!(hint.contains(appdir), "{hint}");
            assert!(hint.contains("any user can create"), "{hint}");
            assert!(
                hint.contains("nothing can allow the AppImage alone"),
                "{hint}"
            );
            assert!(hint.contains(".deb"), "{hint}");
        }
        // An APPDIR the server does not run from is not the AppImage's.
        let (_, hint) = restricted(
            "/usr/local/bin/morecode",
            Some("/tmp/.mount_x"),
            "unconfined",
        );
        assert!(!hint.contains("AppImage"), "{hint}");
        assert!(hint.contains(DEB_SERVER), "{hint}");
    }

    #[test]
    fn no_hint_turns_the_restriction_off_for_the_whole_machine() {
        let cases = [
            (DEB_SERVER, None, "unconfined"),
            (DEB_SERVER, None, "morecode-server (unconfined)"),
            (
                "/tmp/.mount_a/resources/morecode",
                Some("/tmp/.mount_a"),
                "unconfined",
            ),
            (
                "/home/me/morecode/target/debug/morecode",
                None,
                "unconfined",
            ),
        ];
        for (exe, appdir, label) in cases {
            let (_, hint) = restricted(exe, appdir, label);
            assert!(!hint.contains("sysctl"), "{hint}");
            assert!(!hint.contains("userns=0"), "{hint}");
        }
    }

    #[test]
    fn a_hint_is_printed_after_the_layers() {
        let mut detection = detection(true);
        detection.layers[0] = LayerStatus {
            hint: Some("do this".into()),
            ..status(Layer::Bubblewrap, false, "refused".into())
        };
        let report = detection.to_string();
        assert!(report.starts_with("sandbox: DEGRADED"), "{report}");
        assert_eq!(report.lines().last(), Some("hint: do this"), "{report}");
    }
}
