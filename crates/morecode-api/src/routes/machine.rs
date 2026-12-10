//! What this machine has, what runs may take of it, and how well the sandbox isolates them.

use axum::Json;
use axum::extract::State;
use morecode_judge::sandbox::Level;
use serde::Serialize;
use utoipa::ToSchema;

use crate::error::{ApiError, Failures};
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
    /// The most `workers` can be.
    cores: u32,
    memory_mb: u64,
    cpu_limited_by_cgroup: bool,
    memory_limited_by_cgroup: bool,
    /// The range `memory_budget_mb` may take.
    min_memory_budget_mb: u64,
    max_memory_budget_mb: u64,
    /// The limits in force.
    workers: u32,
    memory_budget_mb: u64,
    load: Load,
    sandbox: Sandbox,
}

#[utoipa::path(
    get, path = "/api/machine", operation_id = "getMachine", tag = "machine",
    summary = "See the machine's resources, limits and sandbox layers",
    responses((status = 200, description = "The machine", body = Machine), Failures),
)]
pub(crate) async fn get_machine(State(state): State<AppState>) -> Result<Json<Machine>, ApiError> {
    let machine = state.scheduler.machine();
    let snapshot = state.scheduler.snapshot();
    let detection = state.judge.sandbox().detection();
    Ok(Json(Machine {
        cores: machine.cores(),
        memory_mb: machine.memory_mb(),
        cpu_limited_by_cgroup: machine.cpu_limited_by_cgroup(),
        memory_limited_by_cgroup: machine.memory_limited_by_cgroup(),
        min_memory_budget_mb: machine.min_memory_mb(),
        max_memory_budget_mb: machine.max_memory_mb(),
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
    }))
}
