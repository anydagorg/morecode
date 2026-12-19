+++
title = "Keeping a cache fresh"
topics = ["Caching"]
order = 1
+++

A copy goes stale when the original changes. Either give each entry a time to live, after which it
is read again, or delete the entry whenever the original is written.

## Write through, write around

Writing through updates the cache and the database together, so reads after a write are fresh.
Writing around updates the database only, and the next read fills the cache.
