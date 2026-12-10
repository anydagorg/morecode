//! [`CancelToken`]: how the scheduler asks a running job to stop.

use std::fmt;
use std::panic::{self, AssertUnwindSafe};
use std::sync::{Arc, Condvar, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

type Callback = Box<dyn FnOnce() + Send>;

/// A flag set once, when a running job is to stop. Only the scheduler sets it
/// ([`crate::scheduler::Scheduler::cancel`], [`crate::scheduler::JobHandle::cancel`],
/// [`crate::scheduler::Scheduler::shutdown`]); the job observes it in any of three ways:
/// [`Self::is_cancelled`] between steps, [`Self::wait_timeout`] while it has nothing else to do,
/// or [`Self::on_cancel`] to be called back at once (to kill a child process, say). The job's
/// worker slots are freed when the job's closure returns, not when the token is cancelled.
///
/// When the job's closure returns, the token is **closed**: the scheduler waits for any
/// callback already running to return, drops every callback not yet run (and what it captured),
/// and from then on runs none. So once a job has ended, none of its callbacks is running or will
/// run, and its slots are never reused while one still is.
#[derive(Clone)]
pub struct CancelToken {
    inner: Arc<Inner>,
}

#[derive(Default)]
struct Inner {
    state: Mutex<State>,
    /// Signalled when the token is cancelled, and when the last running callback returns.
    changed: Condvar,
}

#[derive(Default)]
struct State {
    cancelled: bool,
    closed: bool,
    /// Callbacks running now, on whatever thread cancelled the token.
    running: usize,
    callbacks: Vec<Callback>,
}

impl CancelToken {
    /// A token not yet cancelled.
    pub(crate) fn new() -> Self {
        Self {
            inner: Arc::default(),
        }
    }

    /// Cancel: set the flag, wake every [`Self::wait_timeout`] and run every [`Self::on_cancel`]
    /// callback on this thread (none once the token is closed). Returns whether this call did it
    /// (false if already cancelled).
    pub(crate) fn cancel(&self) -> bool {
        let callbacks = {
            let mut state = self.lock();
            if state.cancelled {
                return false;
            }
            state.cancelled = true;
            let callbacks = std::mem::take(&mut state.callbacks);
            if !callbacks.is_empty() {
                state.running += 1;
            }
            callbacks
        };
        self.inner.changed.notify_all();
        if !callbacks.is_empty() {
            let _running = Running(self);
            for callback in callbacks {
                run(callback);
            }
        }
        true
    }

    /// Wait for running callbacks to return, drop the others and run none from now on. Called
    /// by the scheduler when the job's closure has returned, before the job ends.
    pub(crate) fn close(&self) {
        let callbacks = {
            let mut state = self.lock();
            state.closed = true;
            let callbacks = std::mem::take(&mut state.callbacks);
            let _state = self
                .inner
                .changed
                .wait_while(state, |s| s.running > 0)
                .unwrap_or_else(PoisonError::into_inner);
            callbacks
        };
        drop(callbacks);
    }

    /// Whether the token has been cancelled.
    pub fn is_cancelled(&self) -> bool {
        self.lock().cancelled
    }

    /// Block until the token is cancelled or `timeout` passes; returns whether it is cancelled.
    pub fn wait_timeout(&self, timeout: Duration) -> bool {
        let state = self.lock();
        let (state, _) = self
            .inner
            .changed
            .wait_timeout_while(state, timeout, |s| !s.cancelled)
            .unwrap_or_else(PoisonError::into_inner);
        state.cancelled
    }

    /// Call `callback` once, on the thread that cancels, when the token is cancelled; at once,
    /// on this thread, if it already is. Never once the job has ended: a callback registered
    /// after that is dropped, not run. It must not block for long (the job cannot end while it
    /// runs) and must not call the scheduler. A panic in it is caught and printed.
    pub fn on_cancel(&self, callback: impl FnOnce() + Send + 'static) {
        let mut state = self.lock();
        if state.closed {
            drop(state);
            drop(callback);
        } else if state.cancelled {
            state.running += 1;
            drop(state);
            let _running = Running(self);
            run(Box::new(callback));
        } else {
            state.callbacks.push(Box::new(callback));
        }
    }

    fn lock(&self) -> MutexGuard<'_, State> {
        self.inner
            .state
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

/// Run a callback; a panic in it must not stop the others or leave the token busy.
fn run(callback: Callback) {
    if panic::catch_unwind(AssertUnwindSafe(callback)).is_err() {
        eprintln!("morecode: a cancel callback panicked");
    }
}

/// Counts one batch of callbacks as running until dropped.
struct Running<'a>(&'a CancelToken);

impl Drop for Running<'_> {
    fn drop(&mut self) {
        let mut state = self.0.lock();
        state.running -= 1;
        if state.running == 0 {
            self.0.inner.changed.notify_all();
        }
    }
}

impl fmt::Debug for CancelToken {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let state = self.lock();
        f.debug_struct("CancelToken")
            .field("cancelled", &state.cancelled)
            .field("closed", &state.closed)
            .finish()
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
    use std::sync::mpsc;
    use std::thread;

    use super::*;

    #[test]
    fn cancels_once_and_runs_callbacks() {
        let token = CancelToken::new();
        let calls = Arc::new(AtomicUsize::new(0));
        let c = calls.clone();
        token.on_cancel(move || {
            c.fetch_add(1, Ordering::SeqCst);
        });
        assert!(!token.is_cancelled());
        assert!(token.cancel());
        assert!(!token.cancel());
        assert!(token.is_cancelled());
        assert_eq!(calls.load(Ordering::SeqCst), 1);

        let c = calls.clone();
        token.on_cancel(move || {
            c.fetch_add(1, Ordering::SeqCst);
        });
        assert_eq!(calls.load(Ordering::SeqCst), 2);
    }

    #[test]
    fn wait_timeout_wakes_on_cancel() {
        let token = CancelToken::new();
        assert!(!token.wait_timeout(Duration::from_millis(1)));
        let other = token.clone();
        let waiter = thread::spawn(move || other.wait_timeout(Duration::from_secs(30)));
        token.cancel();
        assert!(waiter.join().unwrap());
    }

    #[test]
    fn closing_drops_the_callbacks_and_runs_none_afterwards() {
        let token = CancelToken::new();
        let (tx, rx) = mpsc::channel::<()>();
        token.on_cancel(move || {
            let _ = tx.send(());
        });
        token.close();
        // The callback, and the sender it held, are gone.
        assert_eq!(rx.recv(), Err(mpsc::RecvError));
        let called = Arc::new(AtomicBool::new(false));
        let c = called.clone();
        token.on_cancel(move || c.store(true, Ordering::SeqCst));
        token.cancel();
        assert!(!called.load(Ordering::SeqCst));
    }

    #[test]
    fn closing_waits_for_a_running_callback() {
        let token = CancelToken::new();
        let done = Arc::new(AtomicBool::new(false));
        let (started_tx, started_rx) = mpsc::channel::<()>();
        let d = done.clone();
        token.on_cancel(move || {
            started_tx.send(()).unwrap();
            thread::sleep(Duration::from_millis(200));
            d.store(true, Ordering::SeqCst);
        });
        let canceller = token.clone();
        let cancelling = thread::spawn(move || canceller.cancel());
        started_rx.recv().unwrap();
        token.close();
        assert!(
            done.load(Ordering::SeqCst),
            "close returned before the callback"
        );
        assert!(cancelling.join().unwrap());
    }

    #[test]
    fn a_panicking_callback_does_not_stop_the_others_or_wedge_close() {
        let token = CancelToken::new();
        let calls = Arc::new(AtomicUsize::new(0));
        token.on_cancel(|| panic!("a callback panicked on purpose"));
        let c = calls.clone();
        token.on_cancel(move || {
            c.fetch_add(1, Ordering::SeqCst);
        });
        token.cancel();
        assert_eq!(calls.load(Ordering::SeqCst), 1);
        token.close();
    }
}
