//! The admission rule, with no threads: who waits, who runs, and which cores each run holds.

use std::collections::{BTreeMap, VecDeque};

use super::{JobId, SubmitError};
use crate::resources::{Limits, Machine};

/// What a running job holds: its cores (one per worker slot) and the memory they bring.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Reservation {
    pub(crate) cores: Vec<usize>,
    pub(crate) reserved_mb: u64,
    pub(crate) limits: Limits,
}

impl Reservation {
    pub(crate) fn slots(&self) -> u64 {
        self.cores.len() as u64
    }
}

struct Waiting<T> {
    id: JobId,
    memory_mb: u64,
    payload: T,
}

/// A FIFO queue of jobs and the slots and cores of the running ones. Only the head may start,
/// so a big job is never overtaken by small ones behind it.
pub(crate) struct Queue<T> {
    limits: Limits,
    cpus: Vec<usize>,
    busy: Vec<bool>,
    waiting: VecDeque<Waiting<T>>,
    running: BTreeMap<JobId, Reservation>,
    used_slots: u64,
    reserved_mb: u64,
}

impl<T> Queue<T> {
    pub(crate) fn new(machine: &Machine, limits: Limits) -> Self {
        let cpus = machine.cpus().to_vec();
        Self {
            limits,
            busy: vec![false; cpus.len()],
            cpus,
            waiting: VecDeque::new(),
            running: BTreeMap::new(),
            used_slots: 0,
            reserved_mb: 0,
        }
    }

    pub(crate) fn limits(&self) -> Limits {
        self.limits
    }

    pub(crate) fn used_slots(&self) -> u64 {
        self.used_slots
    }

    pub(crate) fn reserved_mb(&self) -> u64 {
        self.reserved_mb
    }

    /// Whether a job needing `memory_mb` could ever start under the current limits.
    pub(crate) fn check(&self, memory_mb: u64) -> Result<(), SubmitError> {
        if memory_mb > self.limits.memory_budget_mb {
            return Err(SubmitError::TooBig {
                memory_mb,
                budget_mb: self.limits.memory_budget_mb,
            });
        }
        Ok(())
    }

    /// Add a job at the back; [`Self::check`] it first.
    pub(crate) fn push(&mut self, id: JobId, memory_mb: u64, payload: T) {
        self.waiting.push_back(Waiting {
            id,
            memory_mb,
            payload,
        });
    }

    pub(crate) fn waiting_len(&self) -> usize {
        self.waiting.len()
    }

    pub(crate) fn waiting_ids(&self) -> Vec<JobId> {
        self.waiting.iter().map(|w| w.id).collect()
    }

    pub(crate) fn position(&self, id: JobId) -> Option<usize> {
        self.waiting.iter().position(|w| w.id == id)
    }

    pub(crate) fn reservation(&self, id: JobId) -> Option<&Reservation> {
        self.running.get(&id)
    }

    pub(crate) fn running(&self) -> impl Iterator<Item = (JobId, &Reservation)> {
        self.running.iter().map(|(id, r)| (*id, r))
    }

    /// Take a waiting job out of the queue.
    pub(crate) fn remove_waiting(&mut self, id: JobId) -> Option<T> {
        let index = self.position(id)?;
        self.waiting.remove(index).map(|w| w.payload)
    }

    /// Take every waiting job out of the queue, front first.
    pub(crate) fn drain_waiting(&mut self) -> Vec<(JobId, T)> {
        self.waiting.drain(..).map(|w| (w.id, w.payload)).collect()
    }

    /// Free a running job's slots, cores and memory.
    pub(crate) fn release(&mut self, id: JobId) -> Option<Reservation> {
        let reservation = self.running.remove(&id)?;
        for core in &reservation.cores {
            if let Some(index) = self.cpus.iter().position(|c| c == core) {
                self.busy[index] = false;
            }
        }
        self.used_slots -= reservation.slots();
        self.reserved_mb -= reservation.reserved_mb;
        Some(reservation)
    }

    /// Use `limits` for every job that starts from now on. Running jobs keep what they hold.
    /// Returns the waiting jobs that can no longer ever start (each with the memory it needs),
    /// removed from the queue.
    pub(crate) fn set_limits(&mut self, limits: Limits) -> Vec<(JobId, u64, T)> {
        self.limits = limits;
        let (keep, reject): (VecDeque<_>, VecDeque<_>) = self
            .waiting
            .drain(..)
            .partition(|w| w.memory_mb <= limits.memory_budget_mb);
        self.waiting = keep;
        reject
            .into_iter()
            .map(|w| (w.id, w.memory_mb, w.payload))
            .collect()
    }

    /// Start jobs from the front while the front one fits: enough free workers under the current
    /// limits, enough of the budget, and a free core for each slot.
    pub(crate) fn start_ready(&mut self) -> Vec<(JobId, Reservation, T)> {
        let mut started = Vec::new();
        while let Some(head) = self.waiting.front() {
            let limits = self.limits;
            let slots = limits.slots_for(head.memory_mb);
            let reserved_mb = limits.memory_of_slots(slots);
            let free_cores = self.busy.iter().filter(|b| !**b).count() as u64;
            let fits = self.used_slots + slots <= u64::from(limits.workers)
                && self.reserved_mb + reserved_mb <= limits.memory_budget_mb
                && slots <= free_cores;
            if !fits {
                break;
            }
            let head = self.waiting.pop_front().expect("the front exists");
            let mut cores = Vec::new();
            for (index, busy) in self.busy.iter_mut().enumerate() {
                if cores.len() as u64 == slots {
                    break;
                }
                if !*busy {
                    *busy = true;
                    cores.push(self.cpus[index]);
                }
            }
            let reservation = Reservation {
                cores,
                reserved_mb,
                limits,
            };
            self.used_slots += slots;
            self.reserved_mb += reserved_mb;
            self.running.insert(head.id, reservation.clone());
            started.push((head.id, reservation, head.payload));
        }
        started
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn queue(workers: u32, budget: u64) -> Queue<()> {
        Queue::new(
            &Machine::new(0..8, 64 * 1024),
            Limits {
                workers,
                memory_budget_mb: budget,
            },
        )
    }

    #[test]
    fn a_big_job_takes_several_slots_and_distinct_cores() {
        let mut q = queue(4, 1024);
        q.push(JobId(1), 600, ());
        let started = q.start_ready();
        assert_eq!(started.len(), 1);
        assert_eq!(started[0].1.cores, vec![0, 1, 2]);
        assert_eq!(started[0].1.reserved_mb, 768);
        assert_eq!(q.used_slots(), 3);
    }

    #[test]
    fn the_head_is_never_overtaken() {
        let mut q = queue(4, 1024);
        q.push(JobId(1), 256, ());
        q.push(JobId(2), 1024, ());
        q.push(JobId(3), 256, ());
        let started: Vec<_> = q.start_ready().into_iter().map(|s| s.0).collect();
        assert_eq!(started, vec![JobId(1)]);
        assert_eq!(q.waiting_ids(), vec![JobId(2), JobId(3)]);
        q.release(JobId(1));
        let started: Vec<_> = q.start_ready().into_iter().map(|s| s.0).collect();
        assert_eq!(started, vec![JobId(2)]);
        q.release(JobId(2));
        let started: Vec<_> = q.start_ready().into_iter().map(|s| s.0).collect();
        assert_eq!(started, vec![JobId(3)]);
    }

    #[test]
    fn lower_limits_wait_for_running_jobs_and_reject_what_can_never_fit() {
        let mut q = queue(4, 2048);
        for id in 1..=4 {
            q.push(JobId(id), 100, ());
        }
        assert_eq!(q.start_ready().len(), 4);
        q.push(JobId(5), 100, ());
        q.push(JobId(6), 1500, ());
        let rejected = q.set_limits(Limits {
            workers: 2,
            memory_budget_mb: 1024,
        });
        assert_eq!(rejected.len(), 1);
        assert_eq!((rejected[0].0, rejected[0].1), (JobId(6), 1500));
        q.release(JobId(1));
        q.release(JobId(2));
        assert!(q.start_ready().is_empty(), "4 slots were taken, 2 are left");
        q.release(JobId(3));
        assert_eq!(q.start_ready().len(), 1);
    }
}
