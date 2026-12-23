+++
title = "Caching"
topics = ["Foundations"]
order = 5
+++

![A database read takes 50 times as long as a cache read](visuals/caching-speed.json)

A cache keeps copies of busy data in memory, so most reads never reach the database. You pay for that speed with stale data and one more thing that can fail.

## Where caches sit

![Four caches on the way from a browser to the database: client, CDN, in-process and external](visuals/caching-places.json)

A request can be answered in four places before the database. In an interview, start with the external cache.

- **External** (Redis, Memcached): shared by every server, one network hop away.
- **In-process**: the fastest, but each server has its own copy.
- **CDN**: images and other static files, served near the user.
- **Client**: on the user's device, where you have little control.

> **More detail.**
>
> - An external cache grows with the application and handles eviction and expiry for you.
> - In-process memory suits configuration, feature flags, small reference data, rate-limit counters and precomputed values. Put it in front of a shared cache.
> - An update on one server is invisible to the others, which hurts horizontal scaling.
> - An image from an origin in Virginia takes 250 to 300 ms to reach India. A nearby edge answers in 20 to 40.
> - Modern CDNs also cache HTML and public API responses, and run logic at the edge such as personalization or security checks. They cut [network](wiki:networking) distance, and work as a read-through cache in front of the origin.
> - Client caches are the browser's HTTP cache (`Cache-Control`, `ETag`), `localStorage`, or a mobile app's memory. What they hold goes stale and is hard to invalidate.

## When caching helps

![200 million reads a day: most stop at the cache, a few reach the database](visuals/caching-load.json)

Bring up a cache when you can point at the reads that hurt.

- **Many reads.** 200M a day, at 30 to 50 ms each.
- **Slow queries.** A feed that joins posts, followers and likes takes 200 ms. Kept for 60 seconds, it takes about 1 ms.
- **Slightly old is fine.** Profiles, feeds and counts.
- **The database is at its limit**: its CPU is high, or the target is under 10 ms.

> **More detail.**
>
> - Add a good [index](wiki:database-indexing) first. A cache removes repeated work; it does nothing for a slow query that runs once.
> - Cache only hot data. Caching everything wastes memory and adds invalidation for values nobody reads.
> - Name keys by how you look them up: `user:123:profile`, `trending:posts:global`.

## Cache architectures

### Cache-aside, the default

![A cache miss, then a hit, with cache-aside](visuals/cache-aside.json)

The app asks the cache first. On a miss it reads the database and leaves a copy for the next request.

- Only what people ask for is kept.
- A miss costs two trips: the lookup, then the query.

### The other three

![Read-through, write-through and write-behind](visuals/cache-patterns.json)

> **More detail.**
>
> - **Cache-aside** is also called lazy loading, and **write-behind** write-back.
> - **Read-through** puts the logic in one place. Common for CDNs, less so with Redis.
> - **Write-through** fills the cache with data that may never be read. It writes twice, and one write can fail while the other succeeds.
> - **Write-behind** fits logs and analytics. It is rarely used elsewhere.
> - Redis has no write-through of its own: your code or a caching library writes to the database.

## Eviction policies

![The same full cache under LRU, LFU and FIFO: each drops a different key](visuals/cache-eviction.json)

Memory is limited, so a full cache needs a rule for what to drop.

- **LRU** (least recently used): the usual default. What was read lately is likely to be read again.
- **LFU** (least frequently used): for a few items that stay popular, such as trending videos.
- **FIFO** (first in, first out): rarely right, as it can drop a hot item.

> **More detail.**
>
> **TTL** (time to live) is an expiry time, not an eviction policy. It forces entries to refresh, and usually goes with LRU or LFU when stale data is a risk.

## Common problems

### Cache stampede

![A cache stampede, and one request rebuilding the entry](visuals/cache-stampede.json)

A popular key expires and everyone misses at once. The database gets hundreds or thousands of queries in place of one.

- **Request coalescing**: one request rebuilds the entry, the others wait for it.
- **Cache warming**: refresh popular keys before they expire.

> **More detail.**
>
> - It is also called a thundering herd, and coalescing is also called single flight.
> - Short TTLs make it likely.
> - Warming helps when a key expires, not when a write invalidates it.
> - If Redis goes down, every read falls through to the database. Plan fallbacks and circuit breakers.

### Cache consistency

![A profile picture changes in the database while the cache still holds the old one](visuals/stale-cache.json)

The write goes to the database first, so for a moment the cache holds the old value.

- **Invalidate on write**: update or delete the entry right after the write.
- **Short TTL**: stale values disappear by themselves.
- **Accept it** for feeds, counts and metrics.

> **More detail.**
>
> Under the [CAP theorem](wiki:cap-theorem), keeping a cache and a database strictly consistent across a partition is costly. Most designs choose how old a value may be instead. No invalidation scheme is perfect.

### Hot keys

![One node holding a hot key, and the same key copied to three nodes](visuals/hot-key.json)

One key can get millions of requests per second and overload the node that holds it.

- Copy the key to several nodes and spread the reads.
- Keep a copy in each server's memory for the hottest values.
- Rate-limit abusive traffic.

> **More detail.**
>
> Use [sharding](wiki:sharding) to place the copies. The copy in each server's memory is a fallback for extremely hot values.

## In an interview

![Six things to say, in order](visuals/caching-interview.json)

Name the bottleneck before the cache. Then say what you give up: some data is stale, and there is one more dependency.

> **More detail.**
>
> Give a rough number for the bottleneck: reads per day, query latency or database CPU. Cover three failures: a stampede on a popular key, a hot key, and Redis being down. The [interview guide](wiki:interview-guide) has the wider walkthrough.
