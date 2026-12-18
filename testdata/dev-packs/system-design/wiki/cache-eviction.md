+++
title = "When the cache is full"
topics = ["Caching"]
order = 2
+++

A cache has less room than the database, so something must go when a new entry comes in.

## Least recently used

Evict the entry read longest ago. It is simple and fits most workloads, where what was read lately
is read again soon.
