# Core

`crates/morecode-core`: the store, progress, drafts, stars, custom cases, settings, the scheduler and
machine resources. It knows nothing of HTTP, Python or the sandbox.

## Decisions

- **D3.** Progress, history, drafts, stars, custom cases and settings live in SQLite (`morecode.db`,
  WAL). Index tables rebuild from the packs; user tables get versioned migrations and a daily backup
  copy.
- **D8.** Workers and a memory budget are a scheduler admission rule: a run starts only when a worker
  and its memory are free, and a problem that needs more memory takes several slots. Neither setting
  can exceed what the machine has (in Docker, the container's limits); the server refuses higher
  values from every door.
