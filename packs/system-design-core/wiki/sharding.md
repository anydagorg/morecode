+++
title = "Sharding"
topics = ["Foundations"]
order = 6
+++

A single database has a ceiling: storage fills up, writes queue behind one machine, and reads outgrow what replicas can offload. Sharding splits data across independent database servers so storage and read/write throughput grow with the shard count.

## Partitioning vs sharding

Partitioning splits a large table into smaller pieces inside one database instance. Horizontal partitioning divides rows, for example orders by year; vertical partitioning divides columns, keeping frequently accessed ones apart from large or rarely used ones. Queries scan fewer rows and index maintenance gets cheaper, but the data stays on one machine.

Sharding is horizontal partitioning across separate machines. Each shard is a standalone database with its own CPU, memory, storage and connection pool. All sharding is partitioning; not all partitioning is sharding. The question is whether data lives on one machine or many.

## When to shard

Shard only after proving one database cannot carry the load. Three limits justify it:

- **Storage**: 500M users at 5 KB each is 2.5 TB, which one Postgres instance handles. At 1000x growth, 2.5 PB, it passes the ceiling of a large managed database.
- **Write throughput**: 50K writes per second at peak is more than one machine handles well.
- **Read throughput**: 100M daily active users issuing several queries each exhaust read replicas, so reads must spread across shards.

Before sharding, try scaling up, read replicas, a cache ([Caching](wiki:caching-basics)) and query fixes. In an interview, state the bottleneck, explain why one database will not scale, then propose sharding.

## Choosing a shard key

Two choices go together: what to shard by, and the rule that assigns values to shards. A good key has three properties:

- **High cardinality**: many distinct values. A boolean like `is_premium` allows two shards at most, with most users on one; `user_id` gives millions of values.
- **Even distribution**: sharding by country fails if 90% of users are in the US.
- **Aligned with queries**: common reads and writes touch one shard. Sharded by `user_id`, a user's profile and orders live together.

Avoid time-only keys: `created_at` sends every new write to the newest shard while older ones sit idle.

## Sharding strategies

### Range sharding

Each shard owns a continuous range: shard 1 holds user IDs 1–1M, shard 2 holds 1M–2M. Range scans are efficient because a query for IDs 500K–600K hits one shard. Skewed ranges leave one shard with most traffic. Multi-tenant systems fit well when each company's users fall in their own range.

### Hash-based sharding

The default, and what interviewers assume unless told otherwise. Hash the key and take the remainder against the shard count: `shard = hash(user_id) % 4`. Keys distribute evenly. Changing the shard count breaks it: going from 4 shards to 5 turns `% 4` into `% 5`, remapping almost every record and forcing a mass move. Consistent hashing minimizes movement when shards are added or removed ([Consistent hashing](wiki:consistent-hashing-basics)).

### Directory-based sharding

A lookup table records each key's shard, such as `user_to_shard` mapping user 15 to shard 1 and user 87 to shard 4. Moving a noisy user to a dedicated shard is a mapping edit. Every request pays an extra lookup, adding latency, and the directory is a critical dependency: if it fails, the system stops even with healthy shards. Most systems use it only for specific needs.

## Hot spots and the celebrity problem

Even key distribution does not guarantee even load. On a social network sharded by `user_id`, Taylor Swift's shard can take 1000x a normal user's traffic: every profile view, like and message routes there. This is the celebrity problem. Time-based keys create a hot spot by sending all new writes to one shard. Watch per-shard latency, CPU and request volume.

- **Compound shard keys**: combine the key with another dimension, such as `hash(user_id + date)`, spreading one hot user's data across shards over time.
- **Celebrity shard**: a lookup table maps hot accounts to a dedicated shard, isolating them through directory-based routing.
- **Dynamic shard splitting**: MongoDB's balancer splits and migrates chunks when one grows too large or too hot.

## Cross-shard operations

A query without the shard key has to fan out. "Top 10 most popular posts globally" across 64 shards queries all 64, waits for every response and merges the results: 64 times the calls and added latency.

- **Cache cross-shard results with a TTL**: compute once, cache for 5 minutes, serve the next thousand requests from memory. The result is stale during the TTL, acceptable for leaderboards, trending content and aggregate stats ([Caching](wiki:caching-basics)); this sacrifices consistency for speed ([CAP theorem](wiki:cap-theorem)).
- **Denormalize**: duplicate related data onto the same shard. Storing post summaries on the user's shard makes profile and posts one query, at the cost of harder updates.
- **Precompute or accept rare fan-out**: background jobs refresh trending content; an admin dashboard totaling users across shards can afford to be slow.

Frequent cross-shard queries on a core path usually mean the shard key or boundaries are wrong.

## Maintaining consistency

On one database, a transaction wraps related writes atomically: deduct inventory and create the order, or neither. Across shards, the account lives on shard 1 and the transaction record on shard 2, and no single transaction spans both.

**Two-phase commit (2PC)** uses a coordinator. It asks every shard to prepare, waits until all are ready, then locks the rows and commits. It guarantees consistency but is inefficient: locks span multiple round trips, latency grows with shard count, and a failed coordinator or shard can leave participants stuck. Most production systems avoid it.

**The saga pattern** breaks the operation into local steps, each with a reversible compensating action. If step 3 fails, steps 2 and 1 are reversed. To transfer money between users on different shards, deduct from user A on shard 1, add to user B on shard 2, and refund A if the credit fails. This gives eventual consistency without a distributed lock.

The best fix is to avoid cross-shard transactions: keep a user's balance, history and profile on one shard so every write is single-shard. Otherwise, accept brief inconsistency, such as a follower count denormalized across shards that converges in seconds ([CAP theorem](wiki:cap-theorem)). Needing distributed transactions all the time points to the wrong shard key or boundaries.

## Managed sharding in modern databases

Most teams configure sharding rather than build it. NoSQL databases take a partition key and handle routing and rebalancing, but mechanics differ:

- **Cassandra** uses a partitioner such as `Murmur3Partitioner` with virtual nodes, a form of consistent hashing mapping keys to token ranges on nodes.
- **DynamoDB** hashes the partition key into internal partitions and splits or merges them as they grow.
- **MongoDB** uses range-based chunks on the shard key, or ranges over the hash space for hashed keys. A background balancer splits and migrates chunks to keep shards balanced.
- **Vitess and Citus** sit in front of MySQL and PostgreSQL, handling query routing, cross-shard operations and resharding. Vitess online resharding is operator-driven. Aurora and Spanner offer distributed SQL with built-in sharding.

In an interview, naming the partition key and growth plan is enough: DynamoDB with `user_id` as the key, or Vitess on `user_id` with operator-driven online resharding ([Interview guide](wiki:interview-guide)).
