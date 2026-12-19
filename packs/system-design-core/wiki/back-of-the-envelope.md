+++
title = "Back-of-the-envelope estimation"
topics = ["Foundations"]
order = 9
+++

A back-of-the-envelope estimate uses thought experiments and known performance numbers to get a feel for which designs meet a system's requirements. Aim for the right order of magnitude, not precision. Estimates turn vague requirements into sizes and rates (QPS, storage, cache memory, server count) that show whether one machine is enough or whether you need to [shard](wiki:sharding), add a cache, or split a service.

These estimates belong with the non-functional requirements: scale, latency target (for example, under 200 ms), read/write ratio, bandwidth, durability and availability. Run a calculation only when the answer can change your design. Trending topics over 100 posts need one min-heap on one instance; over 100 million, the heap has to be sharded. Otherwise skip the arithmetic and spend the time on architecture. See the [interview guide](wiki:interview-guide) for the full flow.

## Powers of two and data volume

A byte is 8 bits, and one ASCII character takes one byte. Size names change roughly every factor of a thousand, which is ten powers of two:

| Power | Approximate value | Full name | Short name |
| --- | --- | --- | --- |
| 2^10 | 1 thousand | kilobyte | KB |
| 2^20 | 1 million | megabyte | MB |
| 2^30 | 1 billion | gigabyte | GB |
| 2^40 | 1 trillion | terabyte | TB |
| 2^50 | 1 quadrillion | petabyte | PB |

Memory uses binary units (1 KB = 1024 bytes), but 1024 vs 1000 does not matter at interview scale. Always label units: "5" could mean 5 KB or 5 MB.

## Latency numbers that matter

These come from Jeff Dean's 2010 table. Values drift with hardware, so treat them as ranges and trust the gaps more than the digits:

| Operation | Time |
| --- | --- |
| L1 cache reference | ~1 ns (2010: 0.5 ns) |
| Branch mispredict | 3-5 ns |
| L2 cache reference | 4-7 ns |
| Mutex lock/unlock | 20-100 ns |
| Main memory reference | ~100 ns |
| Compress 1 KB with Zippy | 2-10 µs |
| Send 2 KB over a 1 Gbps link | ~20 µs |
| Read 1 MB sequentially from memory | ~250 µs |
| SSD random read | ~16-100 µs |
| Round trip within a datacenter | 0.5-1 ms |
| Disk seek | 2-10 ms |
| Read 1 MB sequentially from disk | ~30 ms on 2010 HDD; under 1 ms on SSD |
| Read 1 MB sequentially from the network | ~10 ms on a 1 Gbps link |
| Round trip California to Netherlands | ~150 ms (50-150 ms cross-region today) |

Memory is fast and disk is slow, so avoid disk seeks. Compression is cheap, so compress before sending data over the internet. Datacenters sit in different regions, so keep cross-region round trips off the request path.

## Availability in nines

Availability is the share of time a service is operational, written as nines. An SLA states the uptime a provider promises; AWS, Google and Azure set most compute SLAs at 99.9% or higher. Most services sit between 99% and 100%, and each extra nine cuts downtime by 10x:

| Availability | Per day | Per week | Per month | Per year |
| --- | --- | --- | --- | --- |
| 99% | 14.40 min | 1.68 h | 7.31 h | 3.65 days |
| 99.9% | 1.44 min | 10.08 min | 43.8 min | 8.76 h |
| 99.99% | 8.64 s | 1.01 min | 4.38 min | 52.60 min |
| 99.999% | 864 ms | 6.05 s | 26.30 s | 5.26 min |
| 99.9999% | 86.4 ms | 604.8 ms | 2.63 s | 31.56 s |

## Worked example: QPS and storage for a Twitter-style feed

Assume 300 million monthly active users, 50% daily active, 2 tweets per user per day, 10% of tweets carry media, and data is kept for 5 years.

```text
DAU             = 300M * 50%                = 150M
Tweets per day  = 150M * 2                  = 300M
Average QPS     = 300M / 86,400 s           ≈ 3,500
Peak QPS        = 2 * average               ≈ 7,000
Media per day   = 300M * 10% * 1 MB         = 30 TB
Media in 5 yrs  = 30 TB * 365 * 5           ≈ 55 PB
```

A tweet is about a 64-byte `tweet_id` plus 140 bytes of text, roughly 204 bytes. The text alone is 300M * 140 B, about 42 GB per day; with the ID it is about 60 GB. Either is tiny next to 30 TB of media, so media storage dominates. The 2x factor turns average load into peak; events can push peaks 5-10x above average. Feeds are read-heavy: each timeline fetch reads many cached tweets, so [caching](wiki:caching-basics) and read replicas matter more than write scaling.

Five years of media, 55 PB, does not fit on one server, so it lives in object storage such as S3 or a distributed store, and metadata likely needs [sharding](wiki:sharding). Estimate the index or hot set too: if the search index fits in RAM, lookups stay at memory speed, and [database indexing](wiki:database-indexing) depends on that working-set size.

## Modern single-machine capacity

Older textbooks quote hardware that no longer exists; relying on those numbers leads to over-engineering and premature sharding. A modern general-purpose server such as an M6i.32xlarge has 512 GiB of RAM and 128 vCPUs; memory-optimized instances reach 4 TB (X1e.32xlarge) and 24 TB (U-24tb1.metal). Local storage runs from 60 TB SSD (i3en.24xlarge) to 336 TB HDD (D3en.12xlarge), and object storage like S3 is effectively unbounded at petabyte scale. Networking is commonly 25 Gbps, with 50-100 Gbps on high-performance instances. Latency is under 1 ms within an AZ, 1-2 ms across AZs in one region, and 50-150 ms cross-region. Check these limits first: a few TB working set fits on one memory-optimized node, and a large database on one host's local SSDs.

## Practical tips for the interview

- Round hard numbers: 99,987 / 9.1 is about 100,000 / 10 = 10,000; exact arithmetic is not the test.
- Write down assumptions so you can revisit them, and label every unit (MB, TB, QPS, ms).
- Expect the same core quantities: average QPS, peak QPS, storage, cache size and server count.
- Useful anchors: a day is 86,400 seconds, so round to 100,000; 1M requests per day is about 12 QPS, 1B per day about 12,000 QPS.
- Say why you are estimating and what decision the result supports. Interviewers grade the reasoning more than the final digit.
