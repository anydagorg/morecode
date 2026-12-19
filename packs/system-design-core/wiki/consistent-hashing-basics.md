+++
title = "Consistent hashing"
topics = ["Foundations"]
order = 7
+++

Consistent hashing assigns keys to servers so that adding or removing a server moves only a small share of the keys. A scaling change becomes a modest reshuffle instead of a storm of cache misses or a full rewrite of sharded data.

## Why modulo hashing breaks

Start with a ticketing system like Ticketmaster. Event data lives in one database until traffic outgrows it, then spreads across several instances. A simple way to route each event to a database is:

```
database_id = hash(event_id) % number_of_databases
```

With 3 databases, `hash(1000) % 3 = 1` puts event #1000 on database 1. Add a fourth and the same event maps to database 0, because the divisor changed from 3 to 4. That happens to most keys, not only those meant for the new server. Data has to move between all four databases, spiking load and making reads slow or fail during the move. Losing a database causes the same problem in reverse: the pool drops from 3 to 2, the divisor changes, and nearly every key maps somewhere new. In a cache, most of those keys miss and fall through to the database behind it.

## The hash ring

Consistent hashing replaces the modulo with a circle. Both servers and keys are hashed into the same fixed space, usually 0 to 2^32 - 1, and treated as points on a ring. A key belongs to the first server encountered moving clockwise from its position, wrapping around at the top.

Take a ring with 100 points and four databases at 0, 25, 50, and 75. A key hashing to 10 stops at database 2 at 25; a key hashing to 80 stops at database 1 at 0. Now add a fifth database at 90. Only keys between 75 and 90 change owner, moving from database 1 to the new node. That range is 15% of the ring, so about 60% of database 1's keys move and every other key stays put. If database 2 at 25 fails instead, only keys in the 0–25 range move, to database 3 at 50. No other node is touched.

On its own this is not enough. Partitions vary in size, and with only a few points a server can own most of the circle. When database 2 fails, database 3 takes its whole range and runs at twice the load of its neighbors.

## Virtual nodes

A virtual node (or replica) places each server at many ring positions instead of one. Rather than hashing `DB1`, the system hashes variations like `DB1-vn1`, `DB1-vn2`, and `DB1-vn3` for every server. The positions interleave, so each server owns many small ranges.

When a server fails, its ranges pass to different clockwise neighbors instead of one. If database 2 goes down, one virtual node may fall to database 1, another to database 3, another to database 4, spreading the load. A new server does the reverse: its virtual positions sit around the ring, so it absorbs a small slice from several existing servers instead of taking everything from one neighbor.

More virtual nodes give a more even split. The cost is metadata: each virtual node is an entry the cluster must store and route through. Real systems choose a count that balances the two, often a hundred or more per server. Virtual nodes fix uneven key distribution, not uneven traffic.

## Hot spots

Consistent hashing spreads keys evenly, but traffic follows demand. A Taylor Swift concert on the ticketing platform can get 100 times the reads of any other event, and all of it lands on one node however evenly keys are spread. That is a hot spot. Common fixes:

- **Read replicas.** Copy the hot key onto several nodes and balance reads among the copies. This is the most common approach and a natural place for replication in a caching design.
- **Key-space salting.** Append a suffix to the hot key, such as `taylor-swift-0` through `taylor-swift-9`, so copies hash to different nodes. Readers fetch from all of them and aggregate the results. The application has to know the key is hot.
- **Adaptive rebalancing.** Watch per-node traffic and move ranges off overloaded nodes. Operationally complex; DynamoDB does a form of it automatically.

The distinction to state in an interview: virtual nodes prevent structural imbalance (uneven partitions), while replication, salting and rebalancing prevent workload imbalance (uneven demand).

## Failure and data movement

Consistent hashing decides where data should live; it does not move terabytes by itself when a node fails. Most distributed databases pair it with replication so failures need no data movement.

DynamoDB replicates each partition across three availability zones. If a primary fails, a replica is promoted through consensus. Cassandra stores copies on the next N consecutive nodes clockwise around the ring, so reads can be served by a surviving replica. Data moves mainly on planned changes: adding capacity or replacing a node to restore the replication factor. Even then, consistent hashing bounds the move to the range the node owns, not the whole dataset.

## In real systems

Apache Cassandra uses consistent hashing with virtual nodes for data placement. Amazon DynamoDB uses it for partition placement. Content delivery networks use it to choose which edge server caches a piece of content. Memcached clients use client-side consistent hashing (the libketama style) to pick a cache server; Google's Maglev load balancer and Discord's Elixir routing use variants.

Not every system works this way. Redis Cluster divides the key space into 16,384 fixed hash slots using `CRC16(key) mod 16384` and assigns ranges to nodes. That is simpler to reason about but needs more coordination when slots move. The term is also used loosely: some systems described as consistent hashing actually use fixed slot ranges, and what matters in practice is bounded data movement during rebalancing.

## Interview framing

Most interviews only need you to acknowledge consistent hashing works under the hood. Designing on DynamoDB or Cassandra, say that the system handles [sharding](wiki:sharding) and partition placement with consistent hashing, then move on. The same goes for [caching](wiki:caching-basics) on a managed service.

Go deeper when asked to design a distributed database, cache, or message broker without an off-the-shelf backend. Be ready to explain why it beats modulo hashing, how virtual nodes spread load, what happens when a node joins or fails, how hot spots are handled with replication and salting, and how it combines with replication for fault tolerance. Each component deserves its own depth; the [interview guide](wiki:interview-guide) covers that call.
