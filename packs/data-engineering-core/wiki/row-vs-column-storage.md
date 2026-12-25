+++
title = "Row vs column storage"
topics = ["Foundations"]
order = 3
+++

![A sum over all sales reads 16 GB in a row store. In a column store, three columns are 2.4 GB and one is 0.8 GB](visuals/column-bytes.json)

A **row store** keeps each row in one piece, a **column store** each column. [Quillby](wiki:data-foundations#the-shop-in-these-lessons), our example shop, asks about 100 million sales but needs few of their 20 columns, so a column store has far less to read.

## The same table on disk

![Three sales on disk: a row store writes sale after sale, a column store writes column after column](visuals/column-layout.json)

A disk is quick to read what lies side by side. So the layout decides which question is cheap: "show me this sale", or "add up all the quantities".

- **Row store**: PostgreSQL and most databases behind an app.
- **Column store**: BigQuery, Snowflake, Redshift, ClickHouse, DuckDB.
- **Same table, same question**: you ask both in SQL, but the values lie on disk in another order.
- **Same order in every column**: the third value of each one belongs to sale 3.

> **More detail.**
>
> - PostgreSQL puts whole rows into pages of 8 KB, and reads a page at a time.
> - That shared order is how a column store puts a row back together: the third country, the third product and the third quantity are all of sale 3.
> - Many column stores first cut a table into groups of rows, then store each group column by column. Snowflake calls a group a micro-partition, and DuckDB a row group.
> - **Wide-column stores are something else.** Cassandra keeps the values of one row together under its key, and HBase does so within each column family. Neither is made for sums over a whole table.

## Adding up one column

![A sum of the quantities reads the whole table in a row store, and one column in a column store](visuals/column-sum.json)

A row store can't pick one value out of a row without loading the rest. What a column store reads depends on how many columns you name.

- **3 of 20 columns**: 2.4 GB in place of 16.
- **`SELECT *`** gives the gain away, as it asks for every column.
- **Wide tables gain most.** With 100 columns, one is a hundredth of the table.

> **More detail.**
>
> - An [index](wiki:database-indexing) helps a row store find a few rows. It does little for a question that needs most of them.
> - The 16 seconds assume a disk that reads 1 GB a second, with nothing compressed and nothing in memory yet.
> - The CPU gains too. Many column stores work on a batch of values of one column at a time, which is called **vectorized execution**.

## Equal values shrink

![The countries of ten sales make 9 runs as they arrive and 3 once sorted, and each run is stored as a pair](visuals/column-runs.json)

The values of one column look alike, so they compress well. Sorting the table puts equal ones next to each other, and there is even less to read.

- **Run-length encoding**: a value once, and how many times it repeats.
- **Dictionary encoding**: a short number for each different value, and a list of what they mean.
- **Whole rows are sorted**, never one column by itself, or the sales would get mixed up.
- **The first column of the sort order** gains the most, as its equal values all lie together.

> **More detail.**
>
> - The sizes: 100 million country values × 8 bytes = 800 MB. With 10 countries on each of 1,000 days there are at most 10,000 runs. A pair of 16 bytes for each makes 160 KB.
> - A column further down the sort order gains less. The price of each sale ends up in no order at all, and shrinks much less.
> - Sorting also lets a query skip data. The store notes the lowest and highest value of each group of rows, and passes over the groups that can't match.
> - Most warehouses pick the encoding for you. The smallest is not always the best: Redshift advises against run-length encoding on a sort key, as it can slow down queries on a range of it.

## New rows come in batches

![One new sale is 20 small writes in a column store, and a day of sales in one batch is 20 large ones](visuals/column-writes.json)

What makes reading cheap makes writing one row expensive. So data goes into a column store in large batches, and changing single rows is best kept rare.

- **Load many rows at once**, from a file or a staging table, and not in a loop.
- **A waiting area** collects small writes until there are enough for a batch.
- **An update** can rewrite a whole group of rows to change one value.

> **More detail.**
>
> - ClickHouse advises at least 1,000 rows for each insert, and ideally 10,000 to 100,000.
> - SQL Server keeps loads under 102,400 rows in a **deltastore**, a row store beside the columns. Quillby's 100,000 a day would wait there too. Queries read both, so new rows show up at once.
> - An [LSM tree](wiki:database-indexing#lsm-trees) does the same: it collects writes in memory, then writes them out sorted.
> - Waiting for a batch makes the data older. A load every night means that today's sales show up tomorrow.

## Which store for which work

![Quillby's shop places and shows orders in a row store, and batches go on to a column store for sums over all sales](visuals/column-choice.json)

Ask how many rows and how many columns a question touches. A few whole rows belong in a row store, and a few columns of very many rows in a column store.

- **Row store**: checkouts, profiles, one order on a screen, changes all day long.
- **Column store**: reports, dashboards, trends over years.
- **Both**: many companies end up here, and pay for it with a copy to keep up to date.

> **More detail.**
>
> - In an interview, say what the choice costs. A column store is slow at single rows, and a second store needs a pipeline.
> - A small table needs none of this. A row store adds up a few million rows quickly enough.
> - Some databases keep both forms of a table. SQL Server can put a columnstore index on a normal table, AlloyDB keeps chosen columns in memory, and TiDB has copies in columns.
