+++
title = "Consistent hashing"
topics = ["Foundations"]
order = 7
+++

![A key walks clockwise around the ring to its server](visuals/ring-walk.json)

Consistent hashing puts servers and keys on one circle. A key belongs to the next server clockwise, so adding or removing a server moves only a small share of the keys.

- A scaling change is a modest reshuffle, not a storm of cache misses.
- Sharded data does not have to be written all over again.

## Why modulo hashing breaks

![Nine events on three databases, and then on four](visuals/ring-modulo.json)

`hash % 3` is the simple way to choose a database. Change the 3 to a 4, and most keys belong somewhere else.

- The data moves between **all** the databases, not only to the new one.
- Reads get slow or fail during the move, as the load spikes.
- Losing a database does the same: the 3 becomes a 2, and nearly every key moves.
- In a cache, most of those keys miss and fall through to the database behind it.

> **More detail.**
>
> Take a ticketing system like Ticketmaster. Its events live in one database until traffic outgrows it, and then on several. A simple way to route an event is:
>
> ```
> database_id = hash(event_id) % number_of_databases
> ```
>
> With 3 databases, `hash(1000) % 3 = 1` puts event #1000 on database 1. With a fourth, the same event is on database 0, because the divisor went from 3 to 4. That happens to most keys, and not only to those meant for the new server.

## The hash ring

![Server 5 joins the ring, and one slice changes hands](visuals/ring-join.json)

A new server takes keys from **one** neighbour only: those between the server before it and itself. Every other key stays where it is.

- The place of a server and of a key is its hash.
- A key past the last server wraps around the top, to the first one.
- Here 15% of the keys move, about 60% of what server 1 had.

> **More detail.**
>
> Servers and keys are hashed into the same fixed space, usually 0 to 2^32 - 1. The pictures use 100 places. A key at 10 stops at server 2, at 25. A key at 80 stops at server 1, at 0.

### When a server fails

![Server 2 dies, and one neighbour gets everything it had](visuals/ring-loss.json)

Only the keys of the failed server move, but **all of them** go to the same neighbour. It then runs at twice the load of the others.

- No other server is touched.
- With only a few places on the ring, the slices are uneven too: one server can own most of the circle.

## Virtual nodes

![Each server has many small places, so what one leaves is shared by the others](visuals/ring-virtual.json)

Give each server many places on the ring instead of one. The places mix, so what a failed server leaves goes to several neighbours.

- A new server takes a small slice from several others, not everything from one.
- More virtual nodes give a more even split.
- The cost is metadata: the cluster stores each one and routes through it.
- They fix uneven **keys**, not uneven **traffic**.

> **More detail.**
>
> A virtual node is also called a replica. Instead of hashing `DB1`, the system hashes variations of it, `DB1-vn1`, `DB1-vn2` and `DB1-vn3`, and does so for every server. Real systems choose a number that balances an even split against the metadata, often a hundred or more for each server.

## Hot spots

![One key that everybody reads: on one node, and copied to three](visuals/ring-hot-key.json)

The ring spreads keys evenly, but people do not read evenly. One famous key can drown its node, and that is a **hot spot**.

- **Read replicas:** copy the hot key to several nodes, and share the reads. The most common fix.
- **Key-space salting:** add a number to the key, `taylor-swift-0` to `-9`, so its copies are on other nodes.
- **Adaptive rebalancing:** watch the traffic of each node, and move ranges off the busy ones.

> **More detail.**
>
> - A Taylor Swift concert can get 100 times the reads of any other event, and all of it lands on one node.
> - Read replicas are a natural place for replication in a [caching](wiki:caching-basics) design.
> - With salting, readers fetch from all the copies and put the results together. The application has to know that the key is hot.
> - Adaptive rebalancing is complex to operate. DynamoDB does a form of it by itself.
>
> **To say in an interview:** virtual nodes prevent structural imbalance (uneven partitions). Replication, salting and rebalancing prevent workload imbalance (uneven demand).

## Failure and data movement

The ring says where data **should** live. It does not move terabytes when a node dies, so most databases keep copies on other nodes too.

- A copy takes over, and nothing has to move.
- Data moves mostly on planned changes, as when you add or replace a node.
- Even then, only the range of that node moves, not the whole dataset.

> **More detail.**
>
> - **DynamoDB** replicates each partition across three availability zones. When a primary fails, a replica is promoted through consensus.
> - **Cassandra** keeps copies on the next N nodes clockwise around the ring, so a replica that survives serves the reads.
> - Replacing a node restores the replication factor, the number of copies there should be.

## In real systems

- **Cassandra** places its data with consistent hashing and virtual nodes.
- **DynamoDB** places its partitions with it.
- **Content delivery networks** choose which edge server caches what.
- **Redis Cluster** does not use it: it has fixed hash slots.

> **More detail.**
>
> - Memcached clients do it themselves, in the libketama style, to pick a cache server. Google's Maglev load balancer and Discord's Elixir routing use variants.
> - Redis Cluster divides the keys into 16,384 slots with `CRC16(key) mod 16384`, and gives ranges of slots to its nodes. That is simpler to reason about, but needs more coordination when slots move.
> - The term is used loosely. Some systems described as consistent hashing have fixed slot ranges. What matters in practice is that little data moves when nodes change.

## Interview framing

Most of the time one sentence is enough: "DynamoDB places its partitions with consistent hashing." Then move on.

- Say the same of Cassandra, or of a managed cache.
- Go deeper when you are asked to **build** a distributed database, cache or message broker.

> **More detail.**
>
> When you go deeper, be ready to explain:
>
> - why it beats modulo hashing
> - how virtual nodes spread the load
> - what happens when a node joins or fails
> - how replication and salting handle hot spots
> - how it works together with replication for fault tolerance
>
> Each part deserves its own depth, and the [interview guide](wiki:interview-guide) covers when to go there. See also [sharding](wiki:sharding) and [caching](wiki:caching-basics).
