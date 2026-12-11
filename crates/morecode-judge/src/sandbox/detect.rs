//! Which layers work on this machine, found by trying each one, with the reason when one does not.

use std::fmt;
use std::fs;
use std::path::Path;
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
                Err(said) => status(Layer::Bubblewrap, false, userns_reason(&said)),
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

/// Why bubblewrap could not make its namespaces, naming the setting that forbids it.
fn userns_reason(said: &str) -> String {
    let sysctl = |name: &str| {
        fs::read_to_string(Path::new("/proc/sys").join(name))
            .ok()
            .map(|value| value.trim().to_owned())
    };
    let setting = if sysctl("kernel/apparmor_restrict_unprivileged_userns").as_deref() == Some("1")
    {
        "AppArmor restricts unprivileged user namespaces (kernel.apparmor_restrict_unprivileged_userns = 1)"
    } else if sysctl("kernel/unprivileged_userns_clone").as_deref() == Some("0") {
        "unprivileged user namespaces are off (kernel.unprivileged_userns_clone = 0)"
    } else if sysctl("user/max_user_namespaces").as_deref() == Some("0") {
        "user namespaces are off (user.max_user_namespaces = 0)"
    } else {
        "bubblewrap failed"
    };
    format!("{setting}: {said}")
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
}
