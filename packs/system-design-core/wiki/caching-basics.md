+++
title = "Caching"
topics = ["Foundations"]
order = 5
+++

Caching keeps copies of frequently used data in memory so a request can skip the database on the next read. A row read from Postgres might take 50ms; the same value from Redis takes about 1ms, and from the server's own memory it takes nanoseconds. That gap is why caching appears in almost every read-heavy design, and why it brings problems around freshness, invalidation, and failure.

## Where caches sit

An **external cache** is a separate service such as Redis or Memcached that every application server shares over the network. It is the default interview answer: it scales with the application and supports eviction and expiry, at the cost of one network hop.

An **in-process cache** lives in the server's own RAM, holding configuration, feature flags, small reference data, rate-limit counters, or precomputed values. Reads skip the network entirely, but each instance keeps its own copy: an update on one server is invisible to the others, and the cache is tied to that server, which hurts horizontal scaling. Use it as an extra layer in front of a shared cache.

A **CDN** caches content on edge servers close to users. Fetching an image from a Virginia origin can take 250 to 300ms for a user in India; a nearby edge answers in 20 to 40ms. CDNs mainly serve static media, though modern ones also cache HTML and public API responses and run edge logic such as personalization or security checks. They cut [network](wiki:networking) distance and act as a read-through cache in front of the origin.

**Client-side caching** lives on the user's device: the browser HTTP cache (`Cache-Control`, `ETag`), `localStorage`, or a mobile app's local memory. It removes network round trips, but the backend has little control over it, so data goes stale and invalidation is harder.

## When caching helps

Bring up caching when you can point to a read bottleneck:

- **Read-heavy traffic.** 10M daily users making 20 requests each is 200M reads a day. At 30 to 50ms per query, caching hot reads removes most of that load.
- **Expensive queries.** A personalized feed joining posts, followers, and likes might take 200ms. Caching it for 60 seconds serves it in about 1ms.
- **Slightly stale data is fine**, as with most profiles, feeds, and counts.
- **High database CPU or a latency target** the database cannot meet, such as sub-10ms responses.

A good [index](wiki:database-indexing) comes first. Caching removes repeated work, not the cost of a slow unique query. Cache only hot data; caching everything wastes memory and adds invalidation work for values nobody reads. Key data by how you look it up, such as `user:123:profile` or `trending:posts:global`.

## Cache architectures

| Pattern | How reads and writes flow | Tradeoff |
|---|---|---|
| **Cache-aside** (lazy loading) | App checks the cache; on a miss it reads the database, stores the result in the cache, and returns it. | Default. Keeps the cache lean; a miss pays both the lookup and the query. |
| **Write-through** | App writes through the cache, which synchronously writes to the database before the write completes. | Cache and database stay in sync, but writes are slower and the cache fills with data that may never be read. It is a dual write: one side can fail while the other succeeds. |
| **Write-behind** (write-back) | App reads and writes only the cache; the cache batches writes and flushes them to the database asynchronously. | Fast writes, but data is lost if the cache dies before flushing. Fits logs and analytics; rarely used. |
| **Read-through** | App asks the cache; on a miss the cache fetches from the database, stores the value, and returns it. | The cache acts as a proxy, centralizing logic. Common for CDNs, less common with Redis. |

Redis does not implement write-through natively; application code or a caching library handles the database write. Cache-aside is the pattern to reach for first.

## Eviction policies

A cache has bounded memory, so it needs a rule for what to drop.

- **LRU (least recently used)** evicts the item untouched longest. It suits workloads where recently read data is likely read again, and it is the usual default.
- **LFU (least frequently used)** evicts the item with the fewest accesses. Good for skewed traffic where a few items stay popular, such as trending videos.
- **FIFO (first in, first out)** evicts by insertion time and ignores usage, so it can drop hot items. Rarely the right choice.
- **TTL (time to live)** is an expiry time, not an eviction policy. It forces entries to refresh and usually pairs with LRU or LFU when staleness is a risk.

## Common problems

### Cache stampede

Also called a thundering herd. A popular key expires and many requests miss at once, sending hundreds or thousands of queries to the database in place of one. Short TTLs make this likely: a homepage feed cached for 60 seconds can expire at exactly 12:01:00 under heavy traffic.

**Request coalescing** (single flight) lets one request rebuild the entry while the others wait for its result. **Cache warming** refreshes popular keys before they expire, which only helps when expiry triggers the rebuild, not when a write invalidates the key. If Redis goes down, every read falls through to the database, so plan fallbacks and circuit breakers.

### Cache consistency

The cache and database can return different values. Most systems read from the cache but write to the database first, leaving a window where the cache holds the old value. If a user updates their profile picture, others may keep seeing the old one until the entry refreshes.

The options are to **invalidate on write** (update or delete the cache entry after the database write, so the next read repopulates it), use **short TTLs** so stale values disappear quickly, or **accept eventual consistency** for feeds, counts, and metrics. Under the [CAP theorem](wiki:cap-theorem), keeping a cache and database strictly consistent across a partition is costly, so most designs choose a freshness bound instead. No invalidation scheme is perfect.

### Hot keys

A hot key takes far more traffic than the rest. If everyone views Taylor Swift's profile, the single key `user:taylorswift` can get millions of requests per second and overload one Redis node or shard.

Store copies of the key on several cache nodes and load balance reads among them, using [sharding](wiki:sharding) to place them. Keep an in-process copy on each application server as a fallback for extremely hot values, and add rate limiting for abusive traffic patterns.

## In an interview

Name the bottleneck before the cache: give a rough read count, query latency, or database CPU figure, then say what caching changes. State what you would cache, the key format, the pattern (cache-aside by default), the eviction rule (LRU plus a TTL), and how invalidation works. Cover the failure cases that matter: a stampede on a popular key, a hot key, or Redis being unavailable.

The tradeoff to state plainly: faster reads and less database load, paid for with stale data, invalidation code, and a dependency that can fail. See [Interview guide](wiki:interview-guide) for the wider walkthrough.
