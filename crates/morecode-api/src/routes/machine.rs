//! What this machine has, what runs may take of it, and how well the sandbox isolates them.

use axum::Json;
use axum::extract::State;
use morecode_judge::sandbox::Level;
use serde::Serialize;
use utoipa::ToSchema;

use crate::error::Failures;
use crate::state::AppState;

#[derive(Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub(crate) enum SandboxLevel {
    Full,
    /// The container is the sandbox, and each run gets its own uid.
    Container,
    /// A layer is missing: show a warning.
    Degraded,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct SandboxLayer {
    name: &'static str,
    available: bool,
    /// Why it is, or is not.
    detail: String,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Sandbox {
    level: SandboxLevel,
    /// The whole report, as `morecode doctor` prints it.
    report: String,
    layers: Vec<SandboxLayer>,
}

/// What the scheduler is doing now.
#[derive(Serialize, ToSchema)]
pub(crate) struct Load {
    used_workers: u64,
    reserved_mb: u64,
    queued: usize,
    running: usize,
}

#[derive(Serialize, ToSchema)]
pub(crate) struct Machine {
    cores: u32,
    memory_mb: u64,
    cpu_limited_by_cgroup: bool,
    memory_limited_by_cgroup: bool,
    /// How many runs may go at once; the server works it out from the cores. A Submit always runs
    /// alone.
    workers: u32,
    /// The memory all running runs may hold together, worked out from the memory. A run that needs
    /// more runs alone.
    memory_budget_mb: u64,
    load: Load,
    sandbox: Sandbox,
    /// The folder that holds your data on the server's machine: the database, `backups/` and the
    /// packs you added. In the Docker image it is `/data`.
    data_dir: String,
}

#[utoipa::path(
    get, path = "/api/machine", operation_id = "getMachine", tag = "machine",
    summary = "See the machine's resources, limits and sandbox layers, and where the data is",
    responses((status = 200, description = "The machine", body = Machine), Failures),
)]
pub(crate) async fn get_machine(State(state): State<AppState>) -> Json<Machine> {
    let machine = state.scheduler.machine();
    let snapshot = state.scheduler.snapshot();
    let detection = state.judge.sandbox().detection();
    let data_dir = state.stores.root().display().to_string();
    Json(Machine {
        cores: machine.cores(),
        memory_mb: machine.memory_mb(),
        cpu_limited_by_cgroup: machine.cpu_limited_by_cgroup(),
        memory_limited_by_cgroup: machine.memory_limited_by_cgroup(),
        workers: snapshot.limits.workers,
        memory_budget_mb: snapshot.limits.memory_budget_mb,
        load: Load {
            used_workers: snapshot.used_workers,
            reserved_mb: snapshot.reserved_mb,
            queued: snapshot.queued.len(),
            running: snapshot.running.len(),
        },
        sandbox: Sandbox {
            level: match detection.level() {
                Level::Full => SandboxLevel::Full,
                Level::Container => SandboxLevel::Container,
                Level::Degraded => SandboxLevel::Degraded,
            },
            report: detection.to_string(),
            layers: detection
                .layers
                .iter()
                .map(|status| SandboxLayer {
                    name: status.layer.name(),
                    available: status.available,
                    detail: status.detail.clone(),
                })
                .collect(),
        },
        data_dir,
    })
}
