+++
title = "Data skew"
topics = ["Batch processing"]
order = 4
+++

![A join on 200 tasks: 199 are done after 2 minutes, and the task with one customer's 694 million clicks runs for 59](visuals/skew-tail.json)

**Data skew** means that a few keys have far more rows than the rest. All rows of one key go to one task, so that task gets much of the work and the stage waits for it. More machines don't help it.

- **The sign**: almost all tasks done, and one or two still running.
- **The proof**: one task reads far more than the median task.
- **The cure** depends on what made the key heavy.

> **More detail.**
>
> - The numbers are assumptions. A reseller's program makes 22 of Quillby's 100 clicks a second: 694 million a year, 347 GB. The rest, 1.23 TB, makes 6 GB for each of 200 tasks.
> - A task is assumed to join 100 MB a second: 61 seconds for 6 GB, and 59 minutes for 353 GB.
> - In Spark's web page, a stage shows the minimum, median and maximum of its task times and of the data each task read.

## Where skew comes from

![Three kinds of heavy key: a huge customer, NULL for visitors not signed in, and a default value such as -1 for guests](visuals/skew-causes.json)

Real data is rarely even. One customer does far more than the rest, a field is often empty, or a program writes the same value when it has none. A shuffle sends equal values to one task.

- **A very large customer**, product or country.
- **NULL keys** that an outer join has to keep.
- **Default values** such as -1 or an empty string.

> **More detail.**
>
> - A [hash of the key](wiki:partitions-and-shuffles) picks the partition. Equal keys get the same one, however many partitions there are.
> - In an inner join a NULL key matches nothing, and Spark leaves those rows out before the shuffle.
> - A `-1` for "unknown" is common in [dimension tables](wiki:dimension-tables#a-row-for-unknown). Every guest then has the same key.

## Spark cuts large partitions

![Adaptive execution finds the 353 GB partition, cuts its clicks into 58 pieces, and reads the matching profiles again for each](visuals/skew-split.json)

Adaptive query execution, on by default, knows the sizes after a shuffle. In a join it cuts a very large partition into pieces, and gives each piece the matching rows of the other side. Look for this before you change anything.

- **Skewed** means over 5 times the median and over 256 MB.
- **Left join**: only the left side can be cut. **Full outer**: neither side.
- **Not group-bys or windows**: their skewed partitions stay whole.

> **More detail.**
>
> - The two settings are `spark.sql.adaptive.skewJoin.skewedPartitionFactor` (5) and `…skewedPartitionThresholdInBytes` (256 MB). A partition has to pass both.
> - Pieces aim at the average size of the other partitions, or 64 MB where that is larger: 353 GB ÷ 6.15 GB makes 58. They are not exactly equal, as Spark cuts between the files of the tasks before the shuffle.
> - It works for sort-merge and shuffled hash joins. If cutting would force one more shuffle later, Spark leaves the partition whole by default.

## Salting

![Ten salts make ten keys of 69 million clicks each, and the reseller's one profile row is copied ten times](visuals/skew-salt.json)

Where Spark doesn't cut a partition, split the key yourself. Give each row of the heavy key a **salt**, a number from 0 to 9, and join on key and salt. The other table needs that key's rows once for each salt.

- **One key becomes ten**, with a tenth of the rows each.
- **Copy** the other side's rows for the key, once for each salt.
- **Copy a side that drops unmatched rows**: either one in an inner join, the right one in a left join.

> **More detail.**
>
> - Make the salt from the row's own values, such as `pmod(hash(at, product), 10)`, so that a [task that runs again](wiki:idempotency-and-backfills#what-breaks-it) gives the same one. All other rows get salt 0.
> - `SELECT … FROM clicks c LEFT JOIN profiles p ON c.customer = p.customer AND c.salt = p.salt`
> - In a right or full outer join, a copy that matches no click would appear in the result as a row of its own.
> - The ten keys may not all land in different tasks. 60 salts would make each piece about 6 GB.
> - Salting every key means copying the whole other table ten times.

## Keep the heavy keys apart

![The reseller's clicks join its one profile row by broadcast, the other clicks by sort-merge, and UNION ALL puts them together](visuals/skew-apart.json)

If a few known keys are heavy, and their rows on the other side are few, take them out. Join them with a broadcast, which shuffles no click, and the rest as usual. Then stack the two results with `UNION ALL`.

- **Find the keys** with a count of rows by key.
- **No shuffle** for the heavy rows.
- **Each row in exactly one half**, or the result is wrong.

> **More detail.**
>
> - The two filters: `customer = 'reseller'`, and `customer <> 'reseller' OR customer IS NULL`. Without the second part, `<>` also drops every NULL.
> - The clicks are read twice, once for each half.
> - If the whole other table is small, broadcast all of it: there is no shuffle by key, and so no skew in the join.

## Take the NULLs out first

![Five clicks, two without a customer: an inner join is the same without them, a left join loses 2 rows unless they are added back](visuals/skew-nulls.json)

A NULL key matches nothing, not even another NULL. For an inner join, rows with NULL keys can go: the result is the same, and Spark drops them itself. A left join must keep them, so set them aside and add them after.

- **Inner join**: dropping the NULL keys changes nothing.
- **Left join**: dropping them loses rows.
- **Set aside and add back**: the same rows, with no task for all the NULLs.

> **More detail.**
>
> - For a left join: join `WHERE customer IS NOT NULL`, then `UNION ALL` the rows `WHERE customer IS NULL`, with the columns of the profile empty.
> - By default a shuffled left join sends every NULL key of the left side to one partition. Spark 4.3 can spread them (`spark.sql.shuffle.spreadNullJoinKeys.enabled`), off by default.
> - Adaptive execution can cut that partition too, as it lies on the left side.

## Which fix for which cause

![NULL keys: drop or set aside. A big key: let Spark cut it, keep it apart with a broadcast, or salt it](visuals/skew-fixes.json)

Find the heavy key first: count the rows by key and look at the top. Then take the cheapest fix that fits. In a join, adaptive execution has often done the work already.

- **More partitions** spread many keys, never a single one.
- **Salting** changes the query and copies data, so try it late.
- **Check** afterwards: the longest task against the median.

> **More detail.**
>
> - To find the key: `SELECT customer, COUNT(*) FROM clicks GROUP BY customer ORDER BY 2 DESC LIMIT 10`.
> - A sum or a count by a skewed key is eased by [partial counts](wiki:partitions-and-shuffles#count-first-then-send) before the shuffle.
> - In an interview, say how you find the key, why it is heavy, which fix you try first and how you check it.
