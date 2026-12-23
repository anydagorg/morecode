+++
title = "Back-of-the-envelope estimation"
topics = ["Foundations"]
order = 9
+++

![A million requests a day is about 12 a second, and a billion about 12,000](visuals/estimate-anchors.json)

An estimate turns a vague requirement into sizes and rates. It tells you whether one machine is enough. Aim for the right order of magnitude. Precision does not matter.

- **What you work out**: requests a second (QPS), storage, cache memory and server count.
- **What it decides**: whether to [shard](wiki:sharding), add a cache or split a service.
- **When to do it**: only when the answer can change your design. If not, work on the architecture.

> **More detail.**
>
> - A back-of-the-envelope estimate uses thought experiments and known performance numbers to get a feel for which designs meet the requirements.
> - It belongs with the non-functional requirements: scale, latency target (for example, under 200 ms), read/write ratio, bandwidth, durability and availability.
> - An answer that changes the design: with 100 trending topics, one min-heap fits on one instance. With 100 million topics, the heap has to be sharded.
> - The [interview guide](wiki:interview-guide) has the full flow.

## Powers of two and data volume

Each size name is about a thousand times the one before it, which is ten powers of two.

| Power | Approximate value | Full name | Short name |
| --- | --- | --- | --- |
| 2^10 | 1 thousand | kilobyte | KB |
| 2^20 | 1 million | megabyte | MB |
| 2^30 | 1 billion | gigabyte | GB |
| 2^40 | 1 trillion | terabyte | TB |
| 2^50 | 1 quadrillion | petabyte | PB |

- **One character** of ASCII text takes one byte, which is 8 bits.
- **Label every unit**: "5" could mean 5 KB or 5 MB.
- **1024 or 1000?** Memory counts 1 KB as 1024 bytes. At interview scale the difference does not matter.

## Latency numbers that matter

![An SSD read, a datacenter round trip, a disk seek and an ocean crossing on one scale](visuals/estimate-latency.json)

Memory is fast, disk is slow, and distance is slowest of all. Trust the gaps between these numbers more than the digits.

- **Avoid disk seeks**: read from memory where you can.
- **Compress before sending** data over the internet, because compression is cheap.
- **Stay in one region**: keep cross-region round trips off the request path.

> **More detail.**
>
> These come from Jeff Dean's 2010 table. Values drift with hardware, so treat them as ranges. The picture uses the slow end of each. Datacenters sit in different regions, which is why a cross-region trip is so long.
>
> | Operation | Time |
> | --- | --- |
> | L1 cache reference | ~1 ns (2010: 0.5 ns) |
> | Branch mispredict | 3-5 ns |
> | L2 cache reference | 4-7 ns |
> | Mutex lock/unlock | 20-100 ns |
> | Main memory reference | ~100 ns |
> | Compress 1 KB with Zippy | 2-10 µs |
> | Send 2 KB over a 1 Gbps link | ~20 µs |
> | Read 1 MB sequentially from memory | ~250 µs |
> | SSD random read | ~16-100 µs |
> | Round trip within a datacenter | 0.5-1 ms |
> | Disk seek | 2-10 ms |
> | Read 1 MB sequentially from disk | ~30 ms on 2010 HDD; under 1 ms on SSD |
> | Read 1 MB sequentially from the network | ~10 ms on a 1 Gbps link |
> | Round trip California to Netherlands | ~150 ms (50-150 ms cross-region today) |

## Availability in nines

![Downtime in a year at 99%, 99.9% and 99.99%: each nine cuts it by ten](visuals/estimate-nines.json)

Availability is the share of time a service is up, written as nines. Each extra nine cuts the downtime by ten.

- **Most services** sit between 99% and 100%.
- **An SLA** states the uptime a provider promises.
- **AWS, Google and Azure** set most compute SLAs at 99.9% or higher.

> **More detail.**
>
> | Availability | Per day | Per week | Per month | Per year |
> | --- | --- | --- | --- | --- |
> | 99% | 14.40 min | 1.68 h | 7.31 h | 3.65 days |
> | 99.9% | 1.44 min | 10.08 min | 43.8 min | 8.76 h |
> | 99.99% | 8.64 s | 1.01 min | 4.38 min | 52.60 min |
> | 99.999% | 864 ms | 6.05 s | 26.30 s | 5.26 min |
> | 99.9999% | 86.4 ms | 604.8 ms | 2.63 s | 31.56 s |

## Worked example: QPS and storage for a Twitter-style feed

![300 million monthly users become 7,000 tweets a second at peak](visuals/estimate-qps.json)

Go from users to tweets a day, then to tweets a second, then to the peak. Say each assumption out loud, so you can change it later.

- **Assume**: 300M users a month, half of them active each day (DAU), 2 tweets each.
- **Peak**: twice the average. Events can push it to 5 to 10 times the average.
- **Feeds are read-heavy**: each timeline fetch reads many cached tweets.

> **More detail.**
>
> [Caching](wiki:caching-basics) and read replicas matter more here than write scaling. The whole sum also assumes that 10% of tweets carry media of 1 MB, and that data is kept for 5 years:
>
> ```text
> DAU             = 300M * 50%                = 150M
> Tweets per day  = 150M * 2                  = 300M
> Average QPS     = 300M / 86,400 s           ≈ 3,500
> Peak QPS        = 2 * average               ≈ 7,000
> Media per day   = 300M * 10% * 1 MB         = 30 TB
> Media in 5 yrs  = 30 TB * 365 * 5           ≈ 55 PB
> ```

### Storage: text against media

![A day of tweets: 60 GB of text and 30 TB of media](visuals/estimate-storage.json)

Media decides the storage design, and the text is tiny next to it. Kept for 5 years, the media comes to about 55 PB, far more than one server holds.

- **Media** goes to object storage such as S3, or to a distributed store.
- **Metadata** likely needs [sharding](wiki:sharding).
- **The search index**: if it fits in RAM, lookups stay at memory speed.

> **More detail.**
>
> - A tweet is about a 64-byte `tweet_id` plus 140 bytes of text, roughly 204 bytes.
> - The text alone is 300M * 140 B, about 42 GB per day. With the ID it is about 60 GB.
> - Estimate the index or hot set too. [Database indexing](wiki:database-indexing) depends on that working-set size.

## Modern single-machine capacity

![What one machine holds: 512 GiB of RAM and 128 vCPUs, up to 24 TB of RAM, up to 336 TB of disk](visuals/estimate-machine.json)

One machine today holds far more than older textbooks say. Relying on their numbers leads to over-engineering and to sharding too early.

- **Network**: commonly 25 Gbps, and 50 to 100 Gbps on high-performance instances.
- **Latency**: under 1 ms within a zone (AZ), and 1 to 2 ms across zones in one region.
- **Object storage** like S3 is effectively unbounded, even at petabyte scale.

> **More detail.**
>
> - An M6i.32xlarge is a general-purpose server. The X1e.32xlarge and U-24tb1.metal are memory-optimized.
> - The disks in the picture are local storage: 60 TB of SSD in an i3en.24xlarge, 336 TB of HDD in a D3en.12xlarge.
> - A working set of a few TB fits on one memory-optimized node.
> - Cross-region latency is 50 to 150 ms.

## Practical tips for the interview

Say why you are estimating and what decision the result supports. Interviewers grade the reasoning more than the final digit.

- **Round hard numbers**: 99,987 / 9.1 is about 100,000 / 10 = 10,000. Exact arithmetic is not the test.
- **Write down assumptions** so you can revisit them, and label every unit (MB, TB, QPS, ms).
- **Expect the same five**: average QPS, peak QPS, storage, cache size and server count.
- **Know the anchors**: 1M requests a day is about 12 QPS, and 1B a day about 12,000 QPS.

> **More detail.**
>
> A day is 86,400 seconds. Round it to 100,000 when you divide in your head.
