+++
title = "Sharding"
topics = ["Foundations"]
order = 6
+++

![Partitioning keeps three pieces of a table in one machine, sharding gives each piece its own machine](visuals/shard-or-partition.json)

One database has a ceiling. Sharding splits the data across independent database servers, so storage, reads and writes all grow with the number of shards.

## Partitioning vs sharding

Ask one question: is the data on one machine or on many? All sharding is partitioning, but not all partitioning is sharding.

- **Horizontal partitioning** divides the rows, for example orders by year.
- **Vertical partitioning** divides the columns: busy ones apart from large or rarely used ones.
- **Sharding** is horizontal partitioning across separate machines.

> **More detail.**
>
> - Partitioning splits a large table into smaller pieces inside one database instance.
> - Queries then scan fewer rows and index maintenance gets cheaper, but the data stays on one machine.
> - Each shard is a standalone database with its own CPU, memory, storage and connection pool.
> - The ceiling of a single database shows in three ways: storage fills up, writes queue behind one machine, and reads outgrow what replicas can take over.

## When to shard

![Three limits of one database, and four things to try before sharding](visuals/shard-limits.json)

Shard only once you have shown that one database cannot carry the load. In an interview, state the bottleneck, explain why one database will not scale, then propose sharding.

- **Storage**: 2.5 PB is past the ceiling of a large managed database.
- **Writes**: 50K a second at peak is more than one machine handles well.
- **Reads**: 100M daily users, with several queries each, exhaust the read replicas.

> **More detail.**
>
> - 500M users at 5 KB each is 2.5 TB, which one Postgres instance handles. It takes 1000x growth to reach 2.5 PB.
> - When replicas are exhausted, reads must spread across shards.
> - Before sharding, try scaling up, read replicas, a cache ([Caching](wiki:caching-basics)) and query fixes.

## Choosing a shard key

![A good shard key and two bad ones, with the share of the load each shard gets](visuals/shard-keys.json)

Two choices go together: what to shard by, and the rule that gives each value a shard. A good key has three properties.

- **Many distinct values** (high cardinality): `user_id` has millions.
- **Even distribution**: no value holds most of the data.
- **Fits the queries**: common reads and writes touch one shard.

> **More detail.**
>
> - A boolean like `is_premium` allows two shards at most, with most users on one.
> - Sharding by country fails if 90% of users are in the US.
> - Sharded by `user_id`, a user's profile and orders live together.
> - Avoid keys made only of time: `created_at` sends every new write to the newest shard while older ones sit idle.

## Sharding strategies

![Users 15, 42 and 87 placed by range, by hash and by directory](visuals/shard-strategies.json)

The rule decides which shard a key goes to. Say hash-based in an interview unless you have a reason for another: it is what interviewers assume.

### Range sharding

Each shard owns a continuous range of the key.

- **Good for** range scans: a query for IDs 500K–600K hits one shard.
- **Bad when** the ranges are skewed: one shard gets most of the traffic.

> **More detail.**
>
> - For example, shard 1 holds user IDs 1–1M and shard 2 holds 1M–2M.
> - Multi-tenant systems fit well when each company's users fall in their own range.

### Hash-based sharding

![Going from 4 shards to 5 with hash % n moves 16 users of 20](visuals/shard-resharding.json)

Hash the key and take the remainder: `shard = hash(user_id) % 4`. Keys spread evenly, but a new shard count changes almost every answer.

- **The default**, unless told otherwise.
- **Changing the shard count breaks it**: `% 4` becomes `% 5`, which forces a mass move.
- **[Consistent hashing](wiki:consistent-hashing-basics)** moves little when shards are added or removed.

### Directory-based sharding

A lookup table records the shard of each key.

- **Flexible**: moving a noisy user to a dedicated shard is one edit.
- **Slower**: every request pays an extra lookup.
- **Fragile**: if the directory fails, the system stops, even with healthy shards.

> **More detail.**
>
> - For example, `user_to_shard` maps user 15 to shard 1 and user 87 to shard 4.
> - The extra lookup adds latency, and the directory is a critical dependency. Most systems use it only for specific needs.

## Hot spots and the celebrity problem

![Everyone opens one profile and its shard is overloaded, then two fixes](visuals/shard-celebrity.json)

Keys spread evenly do not mean load spread evenly. One famous account can overload the shard it lives on.

- **Celebrity shard**: a lookup table gives hot accounts a dedicated shard.
- **Compound key**: `hash(user_id + date)` spreads one user's data across shards over time.
- **Dynamic splitting**: a chunk that grows too large or too hot is split and moved.
- **Watch** the latency, CPU and request volume of each shard.

> **More detail.**
>
> - This is the celebrity problem. On a social network sharded by `user_id`, Taylor Swift's shard can take 1000x a normal user's traffic: every profile view, like and message goes there.
> - Keys based on time create a hot spot too, by sending all new writes to one shard.
> - A compound shard key combines the key with another dimension, such as the date.
> - The celebrity shard isolates hot accounts through directory-based routing.
> - MongoDB's balancer does the dynamic splitting: it splits and migrates chunks.

## Cross-shard operations

![The top 10 posts asked of all 64 shards, then answered from the cache](visuals/shard-fan-out.json)

A query without the shard key has to ask every shard: 64 times the calls, and added latency. If a core path does this often, the shard key or the boundaries are usually wrong.

- **Cache the result** for 5 minutes, and serve the next thousand requests from memory.
- **Denormalize**: copy related data onto the same shard.
- **Precompute**: background jobs refresh trending content.
- **Accept it** when it is rare, as on an admin dashboard.

> **More detail.**
>
> - Asking every shard is called a fan-out. "Top 10 most popular posts globally" queries all 64 shards, waits for every response and merges the results.
> - A cached result is stale during its TTL. That is acceptable for leaderboards, trending content and aggregate stats ([Caching](wiki:caching-basics)). It gives up consistency for speed ([CAP theorem](wiki:cap-theorem)).
> - Storing post summaries on the user's shard makes profile and posts one query, at the cost of harder updates.
> - An admin dashboard that totals users across shards can afford to be slow.

## Maintaining consistency

![A transfer between two shards fails half-way, and the saga refunds it](visuals/shard-saga.json)

No single transaction spans two shards. The best fix is to avoid needing one: keep a user's balance, history and profile on one shard, so every write is single-shard.

- **Saga**: local steps, each with an action that undoes it. No distributed lock.
- **Two-phase commit (2PC)**: every shard gets ready, then all commit. Consistent, but slow and fragile.
- **Accept a short delay** where it is harmless, such as a follower count.

> **More detail.**
>
> - On one database, a transaction wraps related writes atomically: deduct inventory and create the order, or neither. Across shards, the account lives on shard 1 and the transaction record on shard 2.
> - **2PC** uses a coordinator. It asks every shard to prepare, waits until all are ready, then locks the rows and commits.
> - 2PC guarantees consistency but is inefficient: locks span multiple round trips, latency grows with the shard count, and a failed coordinator or shard can leave participants stuck. Most production systems avoid it.
> - **The saga pattern** gives each local step a compensating action. If step 3 fails, steps 2 and 1 are reversed. For a transfer, deduct from user A on shard 1, add to user B on shard 2, and refund A if the credit fails.
> - A saga gives eventual consistency without a distributed lock.
> - A follower count denormalized across shards converges in seconds ([CAP theorem](wiki:cap-theorem)).
> - Needing distributed transactions all the time points to the wrong shard key or boundaries.

## Managed sharding in modern databases

Most teams configure sharding rather than build it. In an interview, naming the partition key and the growth plan is enough.

- **DynamoDB** with `user_id` as the partition key. It splits partitions as they grow.
- **Vitess** on `user_id`, in front of MySQL. An operator starts the online resharding.

> **More detail.**
>
> NoSQL databases take a partition key and handle routing and rebalancing, but the mechanics differ:
>
> - **Cassandra** uses a partitioner such as `Murmur3Partitioner` with virtual nodes, a form of consistent hashing that maps keys to token ranges on nodes.
> - **DynamoDB** hashes the partition key into internal partitions, and splits or merges them as they grow.
> - **MongoDB** uses range-based chunks on the shard key, or ranges over the hash space for hashed keys. A background balancer splits and migrates chunks to keep shards balanced.
> - **Vitess and Citus** sit in front of MySQL and PostgreSQL. They handle query routing, cross-shard operations and resharding. Vitess online resharding is operator-driven.
> - **Aurora and Spanner** offer distributed SQL with built-in sharding.
>
> The [interview guide](wiki:interview-guide) has the wider walkthrough.
