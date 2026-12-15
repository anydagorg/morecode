//! The admission rule, with no threads: who waits, who runs, and which cores each run holds.

use std::collections::{BTreeMap, VecDeque};

use super::{JobId, SubmitError};
use crate::resources::{Limits, Machine};

/// What a running job holds: its cores (one per worker slot) and the memory they bring.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Reservation {
    pub(crate) cores: Vec<usize>,
    pub(crate) reserved_mb: u64,
}

impl Reservation {
    pub(crate) fn slots(&self) -> u64 {
        self.cores.len() as u64
    }
}

struct Waiting<T> {
    id: JobId,
    memory_mb: u64,
    alone: bool,
    payload: T,
}

/// A FIFO queue of jobs and the slots and cores of the running ones. Only the head may start,
/// so a big job is never overtaken by small ones behind it.
pub(crate) struct Queue<T> {
    limits: Limits,
    /// The most memory one job may need ([`Machine::max_memory_mb`]).
    max_memory_mb: u64,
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
            max_memory_mb: machine.max_memory_mb(),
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

    /// Whether a job needing `memory_mb` could ever start on this machine.
    pub(crate) fn check(&self, memory_mb: u64) -> Result<(), SubmitError> {
        if memory_mb > self.max_memory_mb {
            return Err(SubmitError::TooBig {
                memory_mb,
                max_mb: self.max_memory_mb,
            });
        }
        Ok(())
    }

    /// Add a job at the back; [`Self::check`] it first. It runs `alone` when asked to, and when
    /// it needs more than the budget.
    pub(crate) fn push(&mut self, id: JobId, memory_mb: u64, alone: bool, payload: T) {
        self.waiting.push_back(Waiting {
            id,
            memory_mb,
            alone: alone || memory_mb > self.limits.memory_budget_mb,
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

    /// Start jobs from the front while the front one fits: enough free workers, enough of the
    /// budget, and a free core for each slot. One that runs alone waits until nothing else runs,
    /// and then holds every worker and the whole budget, or more if it needs more.
    pub(crate) fn start_ready(&mut self) -> Vec<(JobId, Reservation, T)> {
        let mut started = Vec::new();
        let workers = u64::from(self.limits.workers);
        let budget = self.limits.memory_budget_mb;
        while let Some(head) = self.waiting.front() {
            let (slots, reserved_mb, fits) = if head.alone {
                (workers, budget.max(head.memory_mb), self.running.is_empty())
            } else {
                let slots = self.limits.slots_for(head.memory_mb);
                let reserved_mb = self.limits.memory_of_slots(slots);
                let free_cores = self.busy.iter().filter(|b| !**b).count() as u64;
                let fits = self.used_slots + slots <= workers
                    && self.reserved_mb + reserved_mb <= budget
                    && slots <= free_cores;
                (slots, reserved_mb, fits)
            };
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
            let reservation = Reservation { cores, reserved_mb };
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
        q.push(JobId(1), 600, false, ());
        let started = q.start_ready();
        assert_eq!(started.len(), 1);
        assert_eq!(started[0].1.cores, vec![0, 1, 2]);
        assert_eq!(started[0].1.reserved_mb, 768);
        assert_eq!(q.used_slots(), 3);
    }

    #[test]
    fn the_head_is_never_overtaken() {
        let mut q = queue(4, 1024);
        q.push(JobId(1), 256, false, ());
        q.push(JobId(2), 1024, false, ());
        q.push(JobId(3), 256, false, ());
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
    fn a_job_that_runs_alone_waits_for_the_others_and_holds_them_back() {
        let mut q = queue(4, 1024);
        let next = |q: &mut Queue<()>| -> Vec<_> {
            q.start_ready()
                .into_iter()
                .map(|s| (s.0.get(), s.1))
                .collect()
        };
        q.push(JobId(1), 100, false, ());
        q.push(JobId(2), 100, true, ());
        q.push(JobId(3), 100, false, ());
        assert_eq!(next(&mut q).len(), 1);
        q.release(JobId(1));

        let alone = next(&mut q);
        assert_eq!(alone.len(), 1);
        assert_eq!(alone[0].0, 2);
        assert_eq!(alone[0].1.cores, vec![0, 1, 2, 3]);
        assert_eq!(alone[0].1.reserved_mb, 1024);
        q.release(JobId(2));
        assert_eq!(next(&mut q)[0].0, 3);
    }

    #[test]
    fn a_job_above_the_budget_runs_alone_if_the_machine_has_the_memory() {
        let mut q = queue(4, 1024);
        assert!(q.check(62 * 1024).is_ok());
        assert!(q.check(62 * 1024 + 1).is_err());
        q.push(JobId(1), 100, false, ());
        q.push(JobId(2), 3000, false, ());
        assert_eq!(q.start_ready().len(), 1);
        q.release(JobId(1));
        let started = q.start_ready();
        assert_eq!(started[0].1.reserved_mb, 3000);
        assert_eq!((q.used_slots(), q.reserved_mb()), (4, 3000));
        q.release(JobId(2));
        assert_eq!((q.used_slots(), q.reserved_mb()), (0, 0));
    }
}
