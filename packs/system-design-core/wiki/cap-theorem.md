+++
title = "CAP theorem"
topics = ["Foundations"]
order = 8
+++

The CAP theorem says a distributed system can guarantee only two of three properties at once: consistency, availability and partition tolerance. In practice partition tolerance is mandatory, so the real decision is whether to keep consistency or availability when the network between nodes fails.

## The three properties

- **Consistency**: all nodes see the same data at the same time. Once a write lands on one node, every later read from any node returns that value.
- **Availability**: every request to a non-failing node gets a response. The response may contain stale data, but it is not an error.
- **Partition tolerance**: the system keeps working when messages are lost or the network splits into isolated parts.

Consistency in CAP is not the same as consistency in ACID. CAP consistency is about all nodes agreeing on the latest value at the same moment. ACID consistency means a transaction moves the database from one valid state to another while respecting its constraints. The shared word causes a lot of confusion in interviews, so state which one you mean.

Partition tolerance is not optional. Networks drop packets and links fail, so a distributed system that cannot survive a partition falls apart. That leaves the choice between consistency and availability during a partition.

## A two-server example

Two servers hold copies of user profiles, one in the USA and one in Europe. User A updates their display name through the USA server, and the write replicates to Europe. User B in Europe then reads the profile and sees the new name. Normal operation is simple.

Now the link between the two servers drops. User B requests User A's profile from the Europe server:

- **Choose consistency**: return an error, because the Europe server cannot confirm the data is current.
- **Choose availability**: return the copy it has, which may show the old name.

For a display name, an old name for a few minutes costs little, while no name at all looks broken. Other data calls for the opposite answer.

## Choosing consistency

Ask whether every read must reflect the most recent write. If the answer is yes, the system has to sacrifice availability during a partition.

Common patterns:

- **Distributed transactions**: two-phase commit keeps multiple stores, such as a cache and a database, in sync across nodes. It guarantees agreement but adds complexity and higher latency.
- **Single-node database**: one database instance avoids replication and propagation problems entirely, at the cost of scalability.
- **Higher latency**: waiting for agreement across nodes means each write takes longer to acknowledge.

Use consistency when brief disagreement causes real damage:

- **Ticket booking**: if User A books seat 6A, a partition must not let User B see the seat as available and book it too.
- **E-commerce inventory**: if one toothbrush is left, showing it as available to several users leads to overselling.
- **Financial systems**: a stock trading platform needs an accurate order book. Stale data can produce trades at the wrong price.

Typical technology choices are traditional relational databases such as PostgreSQL and MySQL, Google Spanner, and DynamoDB configured for strong consistency. Once data is [sharded](wiki:sharding) across nodes, more partitions can appear between those nodes, so the consistency cost grows.

## Choosing availability

If stale reads are acceptable for a short window, the system should keep serving requests. The data converges later, which is eventual consistency.

Common patterns:

- **Multiple replicas**: writes replicate asynchronously to other nodes, and reads can be served from any replica even when it lags behind.
- **Change data capture (CDC)**: the primary database's change log is streamed asynchronously to replicas, caches and downstream services. The primary stays available while updates flow through the system.
- **Replica placement**: many systems spread replicas across nodes with [consistent hashing](wiki:consistent-hashing-basics), and caches follow the same replication model, as covered in [caching basics](wiki:caching-basics).

Use availability when a short delay is harmless:

- **Social media**: a user seeing an old profile picture for a few minutes is fine.
- **Content platforms**: a streaming catalog can show an outdated movie description temporarily.
- **Review sites**: slightly stale restaurant hours are more useful than no page at all.

Typical technology choices are Cassandra, DynamoDB in a multi-availability-zone setup, and Redis clusters. Many modern distributed databases support both modes, so the choice often comes down to configuration.

## Different choices for different features

A system does not have to pick one property globally. Break the design down by feature and ask whether brief inconsistency would be catastrophic.

**Ticketmaster** uses both answers. Booking a seat needs consistency to prevent double-booking. Browsing event details and other CRUD reads can favor availability, since a slightly outdated description is acceptable.

**Tinder** works the same way. Matching needs consistency: if two users swipe right at roughly the same time, both should see the match immediately. Viewing a profile can favor availability, since an older photo after an update is harmless.

In an interview, state the split explicitly: consistency for booking transactions, availability for browsing events. If briefly inconsistent data would cause harm, choose consistency; if not, choose availability.

## Levels of consistency

Strong consistency is what most CAP discussions mean, but several weaker models cover the middle ground:

| Model | Guarantee | Example |
|---|---|---|
| Strong | Every read reflects the most recent write | Bank account balances |
| Causal | Related events appear in the same order for everyone | A comment shows after the post it replies to |
| Read-your-writes | A user sees their own updates immediately; others may see older versions | A user edits their profile and sees the change right away |
| Eventual | Updates propagate and the system converges over time | DNS records |

Strong consistency is the most expensive of the four, which is why systems often relax it where they can. Eventual consistency is the default behavior of most distributed databases and the usual result of prioritizing availability.

## In interviews and non-functional requirements

CAP belongs in the non-functional requirements part of an interview, alongside latency, scalability and durability. It shapes the rest of the design: which data stores you pick, whether writes use distributed transactions, and how reads are served.

Once you have listed the functional features, decide the consistency priority for each one. Then justify the tradeoff in terms of impact: double-booking, overselling and wrong prices argue for consistency, while stale profiles, descriptions and hours argue for availability. For more on structuring requirements and tradeoffs, see the [interview guide](wiki:interview-guide).
