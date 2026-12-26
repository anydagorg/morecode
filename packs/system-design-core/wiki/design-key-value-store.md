+++
title = "Design a key-value store"
topics = ["Case studies"]
order = 5
+++

![A playlist on three machines: one misses a write, and the next read repairs it](visuals/kv-repair.json)

A key-value store saves a value under a name and gives it back. Here a music app keeps its playlists in one. The calls are simple, so the interview is about the machines behind them: some are down, and copies disagree.

## Functional requirements

![Four features to offer and three to leave out](visuals/kv-scope.json)

Save a value under a key, and read it back. Then ask how fresh a read has to be, because that decides most of the design.

- **Keys** are short names, such as `playlist:trip`.
- **Values** are small, and the store doesn't look inside them.
- **Each call** may choose a quick answer or a safer one.

> **More detail.**
>
> - Limit the size of a value. DynamoDB, Amazon's hosted store, allows 400 KB for an item. Larger things go to [file storage](wiki:design-file-storage).

## Non-functional requirements

![10 TB of data, 30 TB with three copies, and 1.5 TB on each machine](visuals/kv-load.json)

The data needs many machines, and with 20 of them, one is often down. Nobody should notice.

- **Available**: reads and writes go on while any one machine is down.
- **Durable**: a saved change survives a broken disk.
- **Fast**: 99 calls in 100 take less than 10 ms.
- **Slightly old is fine**: a playlist may be a song behind.

> **More detail.**
>
> - 5 billion keys of 2 KB are 10 TB. Three copies on 20 machines make 1.5 TB and 750 million keys on each. See [estimation](wiki:back-of-the-envelope).
> - We assume 100,000 reads and 20,000 writes a second at the peak. A read asks two copies and a write goes to three, so each machine does about 13,000 a second.
> - A bank balance needs the opposite choice: refuse when unsure. See the [CAP theorem](wiki:cap-theorem).

## Core entities

Of these three, the version is the one people forget.

- **Key**: the name, and the only way to find a value.
- **Value**: some bytes that only the app understands.
- **Version**: the changes it contains. `7:4` means that machine 7 has taken four.

> **More detail.**
>
> A version has one counter for each machine that took a change. `7:6 3:1` is six by machine 7 and one by machine 3.

## API design

![A read returns version 7:4, and the next write says that it is based on 7:4](visuals/kv-api.json)

A write says which version it started from. So the store can tell a newer value from one made at the same time.

- **`get(key)`** returns the value and its version, and sometimes two values.
- **`put(key, value, version)`** saves a value and returns the new version.
- **`delete(key, version)`** is a write too: it leaves a marker.

> **More detail.**
>
> ```text
> GET /v1/keys/playlist:trip?answers=2
>   200 { "values": [ { "songs": [...] } ], "version": "7:4" }
>
> PUT /v1/keys/playlist:trip?answers=2
>   { "value": { "songs": [...] }, "version": "7:4" }
>   200 { "version": "7:5" }
>   503 when fewer than two copies answered
> ```
>
> - After a `503` one copy may still have the write, so the app reads again before it retries.

## High-level design

### Which machines hold a key

![The key lands on a ring of 20 machines, and the next three keep it: 7, 12 and 3](visuals/kv-ring.json)

[Consistent hashing](wiki:consistent-hashing-basics) gives each key its place. The next three machines keep a copy. All machines know the ring, so any of them can take a call and pass it on.

> **More detail.**
>
> - In real systems each machine has many places on the ring. Skip one if its machine already has a copy.
> - Put the three machines in different buildings, or one power cut takes all the copies.

### How many copies must answer

![W=1 and R=1 can miss a write, W=2 and R=2 always share a copy, W=3 and R=1 stops when one machine is down](visuals/kv-quorum.json)

A write goes to all three copies (N = 3). W is how many must confirm it, and R is how many a read asks. We take two and two: a read then meets the last finished write.

- **The rule**: if W + R is more than N, the two groups share at least one copy.
- **The cost**: each call waits for the slower of two machines.
- **For the place in a podcast**, 1 and 1 will do: quick, and sometimes old.

> **More detail.**
>
> - Cassandra lets you choose this for each call. Its Java driver waits for **one** copy unless you say otherwise, so two and two is something you have to ask for.
> - Amazon's Dynamo paper gives N, R, W = 3, 2, 2 as the common setting.
> - DynamoDB is another system. A leader takes the writes for each part of the data, and two of three copies must store them. Reads may be old unless you ask for a strongly consistent one.

## Deep dives

### Do two and two always give the newest value?

![Three cases: a write on its way, a write that failed halfway, and a stand-in that was counted](visuals/kv-limits.json)

No. The rule covers finished writes, on the three real copies. It says nothing about a write that is still running or has failed, or about two at once.

- **We don't count stand-ins**, so the overlap holds.
- **The cost**: if two of a key's three machines are down, its writes fail.

> **More detail.**
>
> - Dynamo chose the other way: a healthy neighbour stands in and counts. This is a **sloppy quorum**. Writes go on, but a read may miss them for a while.
> - One read can show a half-done write and the next can miss it, unless a read finishes its repair before it answers. Cassandra does that by default for quorum reads.
> - "Save only if nobody changed it" needs copies that agree on one order, with Paxos or Raft. That takes more trips.

### What if a machine is down for an hour?

![Machine 16 keeps a hint for machine 12 and hands it over when 12 is back](visuals/kv-hint.json)

Two copies are enough to go on. A neighbour writes down what the third one missed, and hands it over when it returns.

- **Gossip** finds who is down: each second, a machine swaps news with a random other one.
- **No boss**: each machine judges by itself how long is too long.
- **A time limit**: hints pile up, so stop after three hours.

> **More detail.**
>
> - Every machine raises its own counter, and gossip spreads the counters. One that stops rising belongs to a machine that is down or cut off, which look the same from outside.
> - 10 seconds is our choice. With less, slow machines are taken for dead ones.
> - In Cassandra the machine that took the call keeps the hint, and by default stops after 3 hours too.

### How do you find what hints and reads missed?

![Two machines compare a tree of hashes and find 1,000 differing keys among a million](visuals/kv-tree.json)

Hints get lost, and nobody reads old playlists. So copies compare a **hash tree** (Merkle tree) now and then, and send only what differs.

- **Three nets**: a hint in minutes, a repair at the next read, the tree every few days.
- **The cost**: building a tree reads all the keys, so do it at quiet hours.

> **More detail.**
>
> - A leaf is the hash of about 1,000 keys and their values. Every hash above is made from the two below it.
> - Ten levels give 1,024 leaves. With one difference, that is 1 + 2 × 10 = 21 hashes to compare.
> - A delete leaves a marker, a **tombstone**. Without it, a machine that slept through the delete brings the value back. Compare copies before markers are thrown away: after 10 days in Cassandra, by default.

### What if two people change a value at once?

![Two versions, 7:7 and 7:6 3:1, are both kept until the app joins them](visuals/kv-conflict.json)

If one version contains every change of the other, it replaces it. If each has a change the other lacks, they were made at the same time, and the store keeps both.

> **More detail.**
>
> - Compare counter by counter. `7:7` is ahead for machine 7, and `7:6 3:1` for machine 3, so neither wins. `7:8 3:1` is ahead of both and replaces them.
> - This list is called a **version vector**. The Dynamo paper says vector clock.
> - W = 2 and R = 2 don't prevent it: both phones read before either wrote.

### Who joins the two versions?

![The last one wins and loses a song, or the app joins them, or the store does](visuals/kv-merge.json)

The app joins playlists, because it knows that both songs belong. For a setting such as the volume, the last one may win.

- **The last one wins** depends on clocks: a fast clock beats a newer change.
- **Removed songs** come back when two lists are joined, unless "removed" is an entry too.

> **More detail.**
>
> - Cassandra uses "the last one wins" for each column by itself, by timestamp. DynamoDB does it for each item, between regions in its default mode.
> - Riak can hand both values to the app, or join sets, counters and maps itself. Such types are called CRDTs.
> - Another way out: give each song its own key, so two additions never touch the same value.

### What does one machine do with a write?

![A write goes to a log, to memory and to a sorted file, and filters spare a read two files](visuals/kv-disk.json)

A log, then memory, then yes. Sorted files come later. This is an [LSM tree](wiki:database-indexing#lsm-trees): writing is quick, and reading needs some help.

- **A Bloom filter** is a small summary of a file's keys. "No" is certain, "maybe" can be wrong.
- **Merging files** in the background drops old values.

> **More detail.**
>
> - At 10 bits a key a filter is wrong about once in 100 times. For 750 million keys that is about 1 GB of memory.
> - Forcing the log to disk on each write is safest and slowest. Cassandra does it every 10 seconds by default, and relies on the other copies.
> - After a crash, memory is filled again from the log.

### The whole design

![The final design: any machine takes a call, three keep the key, and each has a log, memory and files](visuals/kv-design.json)

All 20 machines run the same program, so there is no main one to lose.

> **More detail.**
>
> - **What to say in order**: the ring, three copies, two answers, hints and repairs, versions, the log and its files.
> - **Expect a follow-up on a busy key**: a list that everyone opens is a [hot key](wiki:consistent-hashing-basics#hot-spots). Put a cache in front of it.
> - **Expect a follow-up on many regions**: wait for two copies in your own region, and update the others afterwards.
