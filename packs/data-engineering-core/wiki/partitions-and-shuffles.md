+++
title = "Partitions and shuffles"
topics = ["Batch processing"]
order = 2
+++

![A filter on nine clicks sends no rows, and a count by product sends six of nine rows to another machine](visuals/shuffle-wide.json)

A table on a cluster is cut into **partitions**, spread over the machines. Some operations work on each partition where it is. Others need rows with the same key in one place, and have to move them. That is a **shuffle**, and often the most expensive part of a job.

- **Stays in place**: a filter, a new column, a choice of columns.
- **Moves rows**: a count for each product, a sort, a list without doubles.
- **Three costs**: rows are written to disk, sent over the network, and read again.

> **More detail.**
>
> - A hash of the key picks the partition: `hash(product)`, and what is left after dividing by the number of partitions. Every machine gets the same number for `pen`.
> - The picture sends click by click. For a count, Spark sends less than that: see [partial counts](#count-first-then-send).
> - [Sharding](wiki:sharding) cuts up a database in the same way, for years. A partition in Spark is there for one step of one job.

## One partition is one task

![1.6 TB of clicks are cut into about 12,000 partitions of up to 128 MB, which is 75 tasks for each of 160 cores](visuals/shuffle-partitions.json)

A core works on one partition at a time. So the number of partitions says how finely the work is cut, and the number of cores how much of it goes on at once. More machines help only while there are partitions left for them.

- **Reading**: Spark cuts large files into partitions of up to 128 MB by default.
- **After a shuffle**: 200 by default, however large the data. Spark may then merge small ones.
- **A file that can't be cut**, such as a large `.json.gz`, is one partition and one task.

> **More detail.**
>
> - The setting for reading is `spark.sql.files.maxPartitionBytes`. Its 128 MB are 134 million bytes, so 1.6 TB make about 12,000 partitions and not 12,500. [Small files](wiki:file-layout-and-tuning#small-files-then-compaction) are put together into one partition.
> - The setting for the shuffle is `spark.sql.shuffle.partitions`.
> - A partition of 133 MB takes about 2 seconds to read, when 16 cores share a disk of 1 GB a second. 75 of them one after the other are the 160 seconds of [the overview](wiki:batch-processing#the-clicks-and-the-cluster-in-these-lessons).

## Narrow and wide operations

![Keeping sales of 3 or more makes each new partition from one old one. Sorting them needs rows from several](visuals/shuffle-kinds.json)

Ask where the rows of a new partition come from. If it is one old partition, the operation is **narrow**. If it can be many, it is **wide** and needs a shuffle. Spark runs narrow steps together, and begins a new stage at each wide one.

- **Narrow**: `where`, `select`, `withColumn`, `union`.
- **Wide**: `groupBy`, `distinct`, `orderBy`, `repartition`, most [joins of two large tables](wiki:joins-at-scale).
- **To make a job quicker**, first count its shuffles, then ask which ones you can drop.

> **More detail.**
>
> - A wide operation can do without a shuffle when the rows already lie right. After a shuffle by customer, a second count by customer needs no new one. [Bucketed tables](wiki:joins-at-scale#bucketed-tables-need-no-shuffle) are stored that way.
> - Filter before you group. The rows that a filter drops never reach the shuffle. Spark often moves the filter forward by itself.
> - `repartition(8000)` is a shuffle that you ask for. `coalesce(100)` on a DataFrame only puts partitions together, with no shuffle.

## Count first, then send

![Counting by product sends 3.2 billion rows click by click, and 60 million as partial counts. By customer it is still 3.0 billion](visuals/shuffle-partial.json)

Each task can count its own clicks before the shuffle, and send one row for each product in place of every click. These are **partial counts**, or partial sums. How much they save depends on how many different keys a task sees.

- **Few keys** (5,000 products): 12,000 tasks × 5,000 rows = 60 million at most.
- **Many keys** (2 million customers): a task sees few of them twice, and sends nearly every row.
- **Spark does it by itself** for `count`, `sum`, `min`, `max` and `avg`.

> **More detail.**
>
> - A task reads 3.2 billion ÷ 12,000 = about 267,000 clicks. If they are spread evenly, they come from about 250,000 different customers. Real customers click several times in a row, which helps a little.
> - An average travels as a sum and a count. The averages of the tasks can't be averaged again, as the tasks have not seen the same number of clicks.
> - In MapReduce the same idea is called a **combiner**, and you have to name it in your program.
> - On RDDs, Spark's older interface, `reduceByKey` adds up before the shuffle and `groupByKey` doesn't.
> - The list of all clicks of a customer can't be made smaller this way. Every row has to travel.

## How many partitions?

![1.6 TB in 200 partitions is 8 GB each, four times the memory of a task. In 8,000 it is 200 MB, and in 800,000 it is 2 MB](visuals/shuffle-count.json)

After a shuffle you choose the number. Divide the data by a size that fits well into the memory of a task: 1.6 TB ÷ 200 MB = 8,000. The default of 200 is right for some jobs, and far too low for this one.

- **Too few**: partitions don't fit into memory, and with 200 only 160 run at first, then 40.
- **Too many**: starting and tracking 800,000 tasks can cost more than their work.
- **About right**: 100 to 200 MB each is a common rule of thumb, and at least 2 or 3 for each core.
- **When in doubt, a little too many.** Spark can merge small ones while the job runs.

> **More detail.**
>
> - We take the shuffle to be as large as the files. In practice it differs: the rows have another format there, and are compressed.
> - The 2 GB: an executor of 54 GB on a machine of 64. Spark uses about 60% of it for this kind of work, some 32 GB, and 16 tasks share that.
> - That merging is part of **adaptive query execution**, on by default since Spark 3.2. It looks at the real sizes after a shuffle and puts small neighbours together. In a group-by or a sort for each customer it doesn't cut up large ones.
> - The other side of 800,000: each of the 12,000 tasks before the shuffle cuts its output into 800,000 pieces. That makes 9.6 billion.
> - More partitions than keys are no use. With 10 countries, at most 10 partitions have rows.
> - This rule assumes that the keys are about the same size. One key with far more rows than the rest needs [another cure](wiki:data-skew).

## When memory runs out

![A task with 2 GB of memory sorts 8 GB: it writes three sorted files to disk, then merges them with the rest](visuals/shuffle-spill.json)

With 200 partitions, each task gets 8 GB to sort and has 2 GB of memory. It doesn't fail. It **spills**: it writes sorted pieces to the local disk, and merges them at the end. The answer is the same, and it takes longer.

- **To see it**, look for "spill" in the details of a stage in Spark's web page.
- **First cure**: more partitions, so that each one fits.
- **Second cure**: more memory for each task, with larger machines or fewer cores for each executor.

> **More detail.**
>
> - If all 16 tasks of a machine do this at once, they write 96 GB and read them again, before compression. At 1 GB a second, that is more than 3 minutes on top.
> - Sorts, group-bys and the shuffle itself can spill. Not everything can: a list of all the clicks of one customer (`collect_list`) has to fit into memory, or the task fails.
> - A little spill does no harm. Act when a stage is slow and writes much of its data to disk.

## See the shuffle in the plan

![The plan of a count by product, from the bottom: read, partial counts, Exchange, add up](visuals/shuffle-plan.json)

You don't have to guess where a job shuffles. `EXPLAIN` in SQL, or `.explain()` on a DataFrame, prints the plan before anything runs. Each **`Exchange hashpartitioning`** is a shuffle by a key.

```text
EXPLAIN SELECT product, COUNT(*) FROM clicks GROUP BY product

AdaptiveSparkPlan isFinalPlan=false
+- HashAggregate(keys=[product], functions=[count(1)])
   +- Exchange hashpartitioning(product, 200)
      +- HashAggregate(keys=[product], functions=[partial_count(1)])
         +- FileScan json [product]
```

- **Read it from the bottom up.** The lowest line runs first.
- **`HashAggregate` twice**: the partial counts before the shuffle, and the totals after it.
- **`200`** is the number of partitions after the shuffle.

> **More detail.**
>
> - This is the plan of Spark 4.3, a little shortened. Real plans have a number behind each column, as in `product#8`.
> - `AdaptiveSparkPlan` says that Spark may still change the plan while it runs. After the run, `isFinalPlan` is `true`, and `AQEShuffleRead coalesced` shows that partitions were merged.
> - `Exchange SinglePartition` sends all rows to one partition. That is fine for one total, and slow for a window over the whole table. A sort of everything shows `Exchange rangepartitioning`.
> - `BroadcastExchange` is something else. It sends [a whole small table](wiki:joins-at-scale#broadcast-the-small-table) to every machine.
> - The same plan is in the SQL tab of Spark's web page, with the rows and bytes of every step.
