+++
title = "CAP theorem"
topics = ["Foundations"]
order = 8
+++

![Consistency, availability and partition tolerance, on the same two servers](visuals/cap-properties.json)

The CAP theorem says a distributed system can guarantee only two of these three at once. Networks do fail, so the real decision is what to keep when one does: consistency or availability.

## The three properties

Partition tolerance is not optional: packets get lost and links fail. That leaves one choice, for the time the network is split.

- **Consistency**: all nodes see the same data at the same time.
- **Availability**: every request to a working node gets a response. It may be stale, but it is not an error.
- **Partition tolerance**: the system keeps working when messages are lost or the network splits.

> **More detail.**
>
> - Consistency means that once a write lands on one node, every later read from any node returns that value.
> - A partition splits the network into isolated parts. A distributed system that cannot survive one falls apart.
> - Consistency in ACID is something else: a transaction moves the database from one valid state to another and respects its constraints. In CAP it is about all nodes agreeing on the latest value at the same moment.
> - The shared word causes a lot of confusion in interviews, so say which one you mean.

## A two-server example

![The link between the USA and Europe is cut: User B gets an error, or an old name](visuals/cap-partition.json)

While the link works, there is nothing to choose. Once it is cut, the Europe server can refuse to answer or answer with what it has.

- **Choose consistency**: return an error, because Europe cannot confirm that its data is current.
- **Choose availability**: return the copy it has, which may be old.
- **For a display name**, choose availability: an old name for a few minutes costs little.

> **More detail.**
>
> Both servers hold copies of the user profiles. No name at all looks broken, which is worse than an old one. Other data calls for the opposite answer.

## Choosing consistency

![Seat 6A sold twice, and a profile picture that is only late](visuals/cap-harm.json)

Ask whether every read must reflect the most recent write. If yes, the system has to give up availability during a partition.

- **Ticket booking**: once User A books seat 6A, User B must not see it as free and book it too.
- **Inventory**: one toothbrush is left, and several users see it as available. You oversell.
- **Finance**: a stock trading platform with a stale order book can trade at the wrong price.

> **More detail.**
>
> Common patterns:
>
> - **Distributed transactions**: two-phase commit keeps several stores, such as a cache and a database, in sync across nodes. It guarantees agreement, but adds complexity and latency.
> - **Single-node database**: one database instance has no replication or propagation problems at all, at the cost of scalability.
> - **Higher latency**: each write waits for agreement across nodes, so it takes longer to acknowledge.
>
> Typical technologies are relational databases such as PostgreSQL and MySQL, Google Spanner, and DynamoDB configured for strong consistency. Once data is [sharded](wiki:sharding) across nodes, more partitions can appear between those nodes, so consistency costs more.

## Choosing availability

![What each choice makes you pick: how writes are copied, and which databases fit](visuals/cap-choices.json)

If stale reads are fine for a short time, keep serving requests. The data converges later, which is called eventual consistency.

- **Social media**: an old profile picture for a few minutes is fine.
- **Content platforms**: a streaming catalog can show an outdated movie description for a while.
- **Review sites**: slightly old restaurant hours are more useful than no page at all.

> **More detail.**
>
> Common patterns:
>
> - **Multiple replicas**: writes are copied to other nodes asynchronously, and any replica can serve reads even when it lags behind.
> - **[Change data capture](wiki:change-data-capture) (CDC)**: the primary database's change log is streamed asynchronously to replicas, caches and downstream services. The primary stays available while updates flow through the system.
> - **Replica placement**: many systems spread replicas across nodes with [consistent hashing](wiki:consistent-hashing-basics). Caches follow the same replication model, as covered in [caching basics](wiki:caching-basics).
>
> Typical technologies are Cassandra, DynamoDB in a multi-availability-zone setup, and Redis clusters. Many modern distributed databases support both modes, so the choice often comes down to configuration.

## Different choices for different features

![Ticketmaster and Tinder each need consistency for one feature and availability for another](visuals/cap-features.json)

A system does not have to pick one property for everything. Go feature by feature, and ask whether a brief inconsistency would be catastrophic.

- **Ticketmaster**: consistency to book a seat, availability to browse events.
- **Tinder**: consistency for a match, availability to view a profile.
- **In an interview**, say the split out loud: which feature gets which, and why.

> **More detail.**
>
> - Ticketmaster needs consistency to prevent double-booking. Event details and other CRUD reads can favor availability, since a slightly outdated description is acceptable.
> - On Tinder, if two users swipe right at roughly the same time, both should see the match immediately. An older photo after an update is harmless.
> - The rule: if briefly inconsistent data would cause harm, choose consistency. If not, choose availability.

## Levels of consistency

![The same post and comment under strong, causal, read-your-writes and eventual consistency](visuals/cap-levels.json)

In most CAP discussions, consistency means strong consistency. Weaker levels cover the middle ground, and cost less.

- **Strong**: bank account balances.
- **Causal**: a comment shows after the post it replies to.
- **Read-your-writes**: you edit your profile and see the change right away.
- **Eventual**: DNS records.

> **More detail.**
>
> | Model | Guarantee | Example |
> |---|---|---|
> | Strong | Every read reflects the most recent write | Bank account balances |
> | Causal | Related events appear in the same order for everyone | A comment shows after the post it replies to |
> | Read-your-writes | A user sees their own updates immediately; others may see older versions | A user edits their profile and sees the change right away |
> | Eventual | Updates propagate and the system converges over time | DNS records |
>
> Strong consistency is the most expensive of the four, so systems often relax it where they can. Eventual consistency is the default of most distributed databases, and the usual result of choosing availability.

## In interviews and non-functional requirements

Bring up CAP with the non-functional requirements, next to latency, scalability and durability. List the features first, then decide the consistency priority of each one.

- **Consistency**, because of double-booking, overselling and wrong prices.
- **Availability**, because stale profiles, descriptions and hours do no harm.
- **Say what it changes**: the data stores, the transactions and how reads are served.

> **More detail.**
>
> Justify each choice by its impact. It shapes the rest of the design: which data stores you pick, whether writes use distributed transactions, and how reads are served. For more on structuring requirements and tradeoffs, see the [interview guide](wiki:interview-guide).
