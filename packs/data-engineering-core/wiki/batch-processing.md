+++
title = "Batch processing"
topics = ["Batch processing"]
overview = "Work on more data than one machine can take: many machines, one job"
+++

![Ten machines read a year of clicks, swap rows, and write one small table for a report](visuals/batch-map.json)

A **batch job** reads data that is complete, works for minutes or hours, and writes a result. When one machine is too slow, a **cluster** of machines shares the job. Most of what is hard about it is the moment when they have to swap rows.

- **Share the reading**: each machine takes its own part of the files.
- **Swap as little as you can**: rows that change machines cost disk, network and time.
- **Expect failures**: with many machines, one of them will break now and then.

> **More detail.**
>
> - Try one machine first. Quillby's `sales` are 16 GB, and a good database on one server answers questions about them in seconds. A cluster is for what no longer fits, or takes too long.
> - In an interview, say how much data the job reads, how much it swaps, and what happens when a machine dies in the middle.

## The clicks and the cluster in these lessons

![A year of clicks is 3.2 billion rows and 1.6 TB, and ten machines read it in 160 seconds](visuals/batch-cluster.json)

These lessons go on with **Quillby**, the [made-up shop of Foundations](wiki:data-foundations#the-shop-in-these-lessons), and with a year of [its clicks](wiki:streaming#the-clicks-in-these-lessons). The numbers are assumptions.

- **A click** is one line of JSON text, of 500 bytes: which customer opened which product, and when.
- **A year** is 365 days at 100 clicks a second: about 3.2 billion clicks, or 1.6 TB.
- **The cluster** has 10 machines, each with 16 cores and 64 GB of memory. That is 160 cores.

> **More detail.**
>
> - 100 × 86,400 seconds × 365 days = 3.15 billion clicks. At 500 bytes each they are 1.58 TB. The lessons round to 3.2 billion and 1.6 TB.
> - 1.6 TB ÷ 10 machines ÷ 1 GB a second = 160 seconds. One machine alone would need 1,600 seconds, about 27 minutes.
> - The files lie on the machines' own disks. In the cloud they are often in object storage, such as Amazon S3, and come over the network. The sums stay the same if each machine still gets 1 GB a second.

## What these lessons cover

- [From MapReduce to Spark](wiki:mapreduce-to-spark): how a job is shared out, what Spark does in another way, and what happens when a machine dies.
- [Partitions and shuffles](wiki:partitions-and-shuffles): which operations move rows between machines, what that costs, and how to see it.
- [Joins at scale](wiki:joins-at-scale): copy the small table or shuffle both, and how Spark chooses.
- [Data skew](wiki:data-skew): why one task runs on while the others are done, and the fixes.
- [File layout and query tuning](wiki:file-layout-and-tuning): folders, file sizes and order, and a slow query fixed step by step.
