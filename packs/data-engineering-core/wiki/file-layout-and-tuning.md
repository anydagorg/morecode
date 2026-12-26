+++
title = "File layout and query tuning"
topics = ["Batch processing"]
order = 5
+++

![One query on a year of clicks reads 1.6 TB as JSON, 79 GB as Parquet, and 216 MB with a folder for each day](visuals/layout-read.json)

A query is often slow because it reads far more than it needs. How the files lie decides that: their format, their folders, their size and the order of the rows inside. A good layout helps every query that fits it.

- **Columns**: a column format reads only the named ones.
- **Folders**: a filter on the day opens only that day.
- **Size and order**: large enough files, sorted by what you filter on.

> **More detail.**
>
> - Assumed: Quillby's clicks take a quarter of their JSON size as Parquet, and have 10 columns of equal size. The query needs 2.
> - What a column format is: [row vs column storage](wiki:row-vs-column-storage).

## A folder for each day

![The clicks lie in one folder for each day, and a query for one day opens one folder of 365](visuals/layout-day.json)

**Partitioning** puts the rows with one value of a column in one folder. A query that filters on that column reads only the folders it needs: **partition pruning**. Choose a column that queries filter on, with few values, such as the day.

- **One folder a day**: `day=2026-11-12/`.
- **Pruning needs a filter** on the partition column.
- **A query for 90 days** reads 90 folders.

> **More detail.**
>
> - "Partition" has two other meanings. In Spark it is [the rows that one task works on](wiki:partitions-and-shuffles#one-partition-is-one-task), and in Kafka [a part of a topic](wiki:logs-and-kafka#a-topic-is-cut-into-partitions). Here it is a part of a stored table.
> - In Spark: `df.write.partitionBy("day")`.
> - With such folders, a filter on the time of a click skips no folder. Filter on `day` itself.
> - Iceberg has **hidden partitioning**: partition by `days(at)`, and a filter on `at` prunes by itself.

## Too many folders

![With a folder for each customer, one load writes 29,800 tiny files, and a query for one day has to look in 2 million folders](visuals/layout-users.json)

A column with millions of values makes a poor partition. Each folder holds very little, each load adds files to thousands of folders, and a query on anything else has to go through all of them.

- **Few values** in the column.
- **At least about 1 GB** in each partition, a rule of thumb of Delta Lake.
- **One customer's query** gains, and nearly every other one loses.

> **More detail.**
>
> - Assumed here: 2 million customers, spread evenly, with no reseller. A load of 30,000 clicks then comes from 29,800 of them.
> - Databricks advises not to partition a table under 1 TB at all, and to cluster it. Quillby's year of clicks in Parquet is 394 GB.
> - To serve queries for one customer, sort or Z-order by customer inside the day folders.

## Small files, then compaction

![Loads every five minutes leave 2,880 small files in a day, and compaction rewrites them as 8](visuals/layout-compact.json)

Loads that run often leave thousands of small files. Each has to be listed, opened and its footer read, whatever its size. **Compaction** rewrites many small files as a few large ones, with the same rows.

- **Causes**: frequent loads, or many tasks that write at once.
- **Fix**: compact on a schedule, or turn on Delta Lake's auto compaction.
- **Size**: Delta Lake and Iceberg default to between 128 MB and 1 GB a file.

> **More detail.**
>
> - Delta Lake: `OPTIMIZE clicks` aims at 1 GB by default, and auto compaction, once on, at 128 MB.
> - Iceberg aims at files of up to 512 MB by default, and rewrites small ones with the `rewrite_data_files` procedure.
> - The old files stay until a clean-up (`VACUUM` in Delta Lake, expiring snapshots in Iceberg), so they take room for a while.
> - A [table format](wiki:warehouse-lake-lakehouse#data-files-and-a-log) shows a reader the old files or the new ones. In a [plain folder](wiki:warehouse-lake-lakehouse#a-folder-is-not-a-table) a reader may see both, and count rows twice.
> - 10 ms to open a file is assumed: 2,880 × 10 ms ÷ 160 cores = 0.18 s. Reading 1.08 GB at 10 GB a second takes 0.11 s.

## Order inside the files

![Sixteen clicks in four files: unsorted every file must be read, sorted by customer one is, and Z-order needs two for either column](visuals/layout-order.json)

A query skips a file when the file's lowest and highest value rule it out. Rows sorted by what you filter on give each file a narrow range. With two such columns, **Z-order** shares the gain between them.

- **Sorted by one column**: best for it, little for the others.
- **Z-order** by two: a fair gain for each.
- **Liquid clustering** in Delta Lake clusters new data bit by bit.

> **More detail.**
>
> - Delta Lake: `OPTIMIZE clicks ZORDER BY (customer, product)`. Each column you add weakens the effect.
> - Liquid clustering is set on the table, `CLUSTER BY (customer, product)`, with up to 4 columns, and applied by `OPTIMIZE`, which you run again as data arrives. It takes the place of partition folders and Z-order.
> - Iceberg can sort in compaction: `strategy => 'sort'`, with `sort_order => 'zorder(customer, product)'`.
> - A [table format](wiki:warehouse-lake-lakehouse#data-files-and-a-log) notes these values for each file, Delta Lake for the first 32 columns by default.
> - Parquet notes them for each [row group](wiki:file-formats#skipping-row-groups) as well, so a sorted file skips parts of itself.

## One fix at a time

![A query falls from 226 seconds to 80 with columns, 22 with day folders, 19 with a broadcast and 3 after compaction](visuals/layout-fixes.json)

Change one thing, measure, and go on. Here reading less came first and gained the most. The join gained little, so measure before you tune it. All the times are worked out from assumed speeds.

- **Columns**: read 3 of 10.
- **Partition**: read 90 days, not 365.
- **Join**: copy the small table in place of a shuffle.
- **Files**: open 720 in place of 259,200.

> **More detail.**
>
> - Assumed: each of 10 machines reads 1 GB a second and receives 1.25 GB, a task sorts and joins 100 MB a second on each of 160 cores, and opening a file takes 10 ms of a core.
> - A lookup in a copied table is assumed to take no time of its own.
> - As it is: 158 s to read 1.6 TB, 66 s to open 1 million files and 3 s for the join.
> - The join shuffles 12.5 GB: two columns of 90 days of clicks, and 40 MB of customers. A hint copies the 40 MB instead, as Spark's own limit is 10 MB.

## Where to look first

![One task far longer means skew, many tiny files mean compaction, spill means too little memory for each partition](visuals/layout-look.json)

A slow job has a stage that takes most of its time. Open it in Spark's web page. Compare what it read with what the query needs, and its longest task with the median. That usually names the fix.

- **Time**: find the slowest stage first.
- **Input**: more than needed means format or partitions.
- **Tasks**: one long one, or very many tiny ones.
- **Shuffle and spill**: how much moved, and how much went to disk.

> **More detail.**
>
> - The stages tab shows the time, data read and spill of each task. The SQL tab shows the rows and bytes of each step of a query.
> - Ask what the job is for. A job that runs once a night and ends at 02:40 may not need tuning at all.
