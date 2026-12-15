+++
title = "Caching"
topics = ["Caching"]
overview = "Keep what is read often close"
+++

A cache keeps a copy of what is read often, nearer to the reader than the database is.

![A read that the cache answers, and one that goes on to the database](visuals/cache-read.json)

## When it helps

When the same things are read far more often than they change, and an answer a little out of date
is acceptable. Check [the requirements](wiki:requirements) first: they say how stale is too stale.
