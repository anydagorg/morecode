+++
title = "Joins at scale"
topics = ["Batch processing"]
order = 3
+++

![Bringing matching rows together: copy the small table to every machine, or move the rows of both tables by their key](visuals/join-two.json)

A **join** puts the rows of two tables side by side where a key matches. The two rows have to be on one machine. Spark gets them there in one of two common ways: it copies the small table to every machine, or it shuffles both.

- **Broadcast join**: every machine gets the whole small table.
- **Sort-merge join**: both tables are [shuffled](wiki:partitions-and-shuffles) by the key, then sorted.
- **The sizes of the two sides** mostly decide which.

> **More detail.**
>
> - A third way, the **shuffled hash join**, shuffles both sides too, and then builds a lookup table from the smaller one in place of sorting.
> - A join on something other than equal values, such as `a.at < b.at`, can't be split by a key. Spark then has to compare rows pair by pair, which is very slow for two large tables.

## Broadcast the small table

![The driver gathers products, 1 MB, and each of 10 machines gets a copy. Each task looks up its own clicks in it](visuals/join-broadcast.json)

When one table is small, send it to the data. Spark gathers it at the driver and sends a copy to every machine, where each task looks up its own rows. The large table is not shuffled.

- **No shuffle** of the large table, however large it is.
- **By itself below 10 MB**: `spark.sql.autoBroadcastJoinThreshold`.
- **The whole table sits in memory**, on the driver and on every executor.

> **More detail.**
>
> - In a plan it is `BroadcastHashJoin`: the copy is a hash table, which finds the row for a key at once.
> - All tasks of one executor share that executor's copy.
> - The 10 MB are about what Spark expects the table to take, not what it takes. Set the threshold to -1 and Spark broadcasts nothing by itself.
> - By default Spark won't broadcast a table of 8 GB or more (`spark.sql.maxBroadcastTableSize`).

## Shuffle both, then merge

![One task gets the rows of four customers from both tables, sorts them, and walks down both lists once](visuals/join-merge.json)

When neither table is small, both are shuffled by the join key, so equal keys meet in one task. Each task sorts its two sides and walks down them together. This is Spark's usual join for two large tables.

- **Works for large tables**: a sort that runs out of memory spills to disk.
- **Costs two shuffles and two sorts.**
- **All rows of one key go to one task**, which is the root of [data skew](wiki:data-skew).

> **More detail.**
>
> - The walk works because both sides are in order: the side with the smaller key moves on. When a key repeats on both sides, every pair of their rows comes out, so a key that is frequent on both sides makes a very large result.
> - The shuffled hash join skips the sort, but the lookup table of a partition has to fit into the task's memory. With default settings Spark picks it mostly when a hint asks for it.

## What crosses the network

![Copying products sends 10 MB against 1.4 TB for a shuffle. For two tables of 1.6 TB the copy would send 16 TB against 2.8 TB](visuals/join-traffic.json)

A broadcast sends the small table once for each machine. A shuffle sends nearly all of both tables. So the copy wins easily when one side is small, and loses when both are large.

- **Broadcast**: the small table × the number of machines.
- **Shuffle**: about 9 in 10 rows of both tables, on 10 machines.
- **A shuffle also writes to disk**, before anything is sent.

> **More detail.**
>
> - A row lands on its own machine once in 10 times, so (1.6 TB + 1 MB) × 9/10 = 1.4 TB cross the network. This assumes that keys are spread evenly, with no compression.
> - At 1.25 GB a second for each of 10 machines, 1.4 TB take almost 2 minutes on the network alone.
> - With more machines the copy costs more: 1,000 machines receive 1 GB of a 1 MB table in all, which is still little.

## A small table that grew

![A table with a broadcast hint grows from 2 MB to 200 MB and then 6 GB, and the driver with 4 GB of memory can't hold it](visuals/join-grew.json)

A `BROADCAST` hint stays in the code while its table grows. Spark copies a hinted table whatever size it expects, so one day the job fails. When an old job starts failing, look for hints and for a raised limit.

- **A hint overrides** the 10 MB limit.
- **The driver** gathers the table first, so it often fails first.
- **Remove the hint** and Spark chooses by size again.

> **More detail.**
>
> - The hint: `SELECT /*+ BROADCAST(s) */ … FROM clicks c JOIN segments s ON c.customer = s.customer`.
> - By default the driver has 1 GB of memory (`spark.driver.memory`), and takes in at most 1 GB of results from tasks (`spark.driver.maxResultSize`). A large broadcast often stops at one of these, long before 8 GB.
> - Without any hint Spark can be fooled too. Its estimate starts from the size of the files, and a compressed file of 8 MB may be far larger in memory.

## Bucketed tables need no shuffle

![Both tables are written once into three buckets by customer. Each task then reads its two buckets, and nothing moves](visuals/join-bucketed.json)

If two large tables are joined by the same key again and again, write each in **buckets** of that key. Equal keys then lie in buckets of the same number, and the join reads them straight. The shuffle is paid once.

- **Same key and same number of buckets** on both sides.
- **No `Exchange`** in the plan. Spark still sorts each bucket.
- **Worth it** for a join that runs often.

> **More detail.**
>
> - In Spark: `df.write.bucketBy(n, "customer").sortBy("customer").saveAsTable("clicks_bucketed")`. Buckets need a table, saved with `saveAsTable` or made in SQL with `CLUSTERED BY`, not plain files written to a path.
> - A real table of clicks would have thousands of buckets. Repartition by the key before writing, or every task adds a file to many buckets.
> - Iceberg tables partitioned by `bucket(n, customer)` on both sides can join without a shuffle too, called a **storage-partitioned join**. In Spark this needs `spark.sql.iceberg.planning.preserve-data-grouping` to be on.

## The planner needs sizes

![The planner expects 40 MB and plans a sort-merge join. After the shuffle it measures 4 MB and switches to a broadcast join](visuals/join-planner.json)

Spark picks a join from what it expects each side to weigh. That starts from file sizes and statistics, and by default doesn't reckon what a filter inside the files leaves. **Adaptive query execution**, on by default, measures after a shuffle and can still change the join.

- **Before the run**: file sizes, and statistics from `ANALYZE TABLE`.
- **During the run**: real sizes, after each shuffle stage.
- **A late switch** saves the sorting, not the shuffle already done.

> **More detail.**
>
> - To let the planner reckon what a filter leaves, you turn on cost-based optimization (`spark.sql.cbo.enabled`, off by default) and collect statistics of the columns.
> - The measured limit is `spark.sql.adaptive.autoBroadcastJoinThreshold`, by default the same 10 MB.
> - After the switch, tasks read the shuffle files that are on their own machine where they can.
> - The same feature merges small partitions and cuts skewed ones, see [data skew](wiki:data-skew#spark-cuts-large-partitions).
> - The plan shows `BroadcastHashJoin` in place of `SortMergeJoin` once `isFinalPlan=true`.

## Which join, and when

![By size: broadcast under 10 MB, sort-merge for two large tables. By join type: an outer join can't copy the side it keeps](visuals/join-choose.json)

Name the sizes of both sides, the join type and how often it runs. A broadcast can't copy the side whose unmatched rows must be kept: the left one in a left join, both in a full one.

- **Small against large**: broadcast is the cheapest.
- **Hints**: `BROADCAST`, `MERGE`, `SHUFFLE_HASH`. Spark drops one that can't work.
- **Check the plan** with [`.explain()`](wiki:partitions-and-shuffles#see-the-shuffle-in-the-plan).

> **More detail.**
>
> - Why the kept side can't be copied: every machine has a full copy of it, and only part of the other side. A machine can't know whether a row without a match found one elsewhere.
> - `LEFT SEMI` and `LEFT ANTI` joins can copy the right side only, like a left join.
> - When both sides have a `BROADCAST` hint, Spark copies the one it expects to be smaller, if the join type allows it.
