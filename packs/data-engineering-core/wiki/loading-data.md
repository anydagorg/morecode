+++
title = "Loading: append, replace, merge"
topics = ["Pipelines"]
order = 3
+++

![One day's three orders loaded three ways: appending lists two orders twice, replacing and merging don't, and replacing from a file of only the changes loses an order](visuals/load-ways.json)

Loading writes a pipeline's rows into a table of the warehouse. There are three basic ways: **append** them, **replace** a part of the table, or **merge** them into it row by row.

- **Append**: add the rows, and leave what is there.
- **Replace**: delete a day's rows, or the whole table, and write them anew.
- **Merge**, or upsert: change the row with the same key, or add it if there is none.

> **More detail.**
>
> - What is replaced is often a **partition**, such as one day. BigQuery can write over one partition, and Delta Lake can write over the rows that match a condition, with `replaceWhere`.
> - The plain form: delete the day and insert its rows in one transaction, so that a reader sees the old day or the new one.

## A load that runs twice

![A load's script stops before noting that Monday is done and runs again: appending ends with 6 rows and €134, replacing with 3 rows and €67](visuals/load-retry.json)

A load can stop after its rows are in and before anyone has written that down. Then it runs again. With append the table has the rows twice, and no error says so.

- **Replace**, and a **merge** that sets values, end the same after a second run.
- **Append** needs a memory of what has been loaded.
- **Plan for two runs**: one day a job will run again, so make that harmless.

> **More detail.**
>
> - Snowflake's `COPY` remembers for 64 days which files it has loaded into a table, and skips them. With `FORCE = TRUE` it loads them again.
> - A load job in BigQuery is applied all at once when it ends, or not at all. The trouble here is a job that worked, and a script that never heard of it.
> - An old batch that runs again after a newer one can bring old values back, with replace and with merge.

## Staging, then swap

![Writing straight into the products table shows a report 2,000 of 5,000 products, while a new table that is swapped in never shows a part](visuals/load-swap.json)

A load made of several files or statements can be seen halfway. So write into a **staging** table that no one reads, check it there, and then publish it in one step.

- **One statement** in PostgreSQL, BigQuery or Snowflake is all or nothing.
- **[Check before you publish](wiki:data-quality-checks#check-before-you-publish)**: the number of rows, and no key twice.
- **Keep the old table** for a while, so that you can swap back.

> **More detail.**
>
> - Snowflake has `ALTER TABLE products_new SWAP WITH products`, which swaps the two in one transaction. In PostgreSQL, rename both tables in one transaction; readers wait for that moment. A view still reads the old table afterwards, so make it anew.
> - PostgreSQL's `TRUNCATE` has a trap: a reader whose view of the data was taken before it can find the table empty.
> - A staging table is useful for a merge too: load the batch into it, then merge it from there in one statement.

## Updates and deletes: keep the last

![A batch with two changes of order 5105 makes a merge fail; keeping the last change of each order first, it deletes 5104 and marks 5105 as shipped](visuals/load-cdc.json)

A batch from [change data capture](wiki:change-data-capture#a-change-as-an-event) can hold several changes of one row. Keep only the **last** one of each key, by its position in the log, and merge those.

```sql
MERGE INTO orders AS t
USING last_changes AS s ON t.order_id = s.order_id
WHEN MATCHED AND s.op = 'delete' THEN DELETE
WHEN MATCHED THEN UPDATE SET status = s.status
WHEN NOT MATCHED AND s.op <> 'delete' THEN
  INSERT (order_id, status) VALUES (s.order_id, s.status);
```

- **Insert or update**: the row takes the last state.
- **Delete**: when the last change is a delete, the row goes.
- **Order by position**, not by time: two changes can have the same one.

> **More detail.**
>
> - BigQuery and PostgreSQL stop with an error when two rows of the batch would change one row, and so does Snowflake with its default setting.
> - Two rows of the batch with a key that the table doesn't have yet are both inserted, unless the database enforces that the key is unique.
> - A reader of the log can send old changes again. To skip them, keep each row's position and apply only newer ones. For that, a deleted row has to stay, marked as deleted: see [the merge of the orders pipeline](wiki:design-orders-pipeline#updates-deletes-and-changes-out-of-order).

## Load in bulk

![Writing 100,000 sales takes 17 minutes with one row in each statement, 2 seconds with 1,000 rows in each and 1 second in one load](visuals/load-bulk.json)

Each statement costs something whatever it holds: it has to be sent, planned and committed. With one row in each, that cost is paid 100,000 times. The times are assumptions.

- **Collect rows** and write thousands at once.
- **A column store** [wants large batches](wiki:row-vs-column-storage#new-rows-come-in-batches): small inserts leave small pieces to tidy up.
- **It can be a limit**: a plain BigQuery table takes 1,500 load jobs a day.

> **More detail.**
>
> - The 1,500 are for a table without partitions, and count load, copy and query jobs that append to it or write over it. Statements such as `INSERT` and `MERGE`, and streaming, are not counted.
> - Rows that must show up within seconds are streamed, a different way in with its own price.

## Which way for which table

![Of four tables, parcel scans are appended, daily revenue is replaced a day at a time, orders are merged and products are replaced whole](visuals/load-choose.json)

Ask what changes in the source, and how large the table is.

- **Only new rows**, such as scans of parcels: append, and make sure nothing is loaded twice.
- **A figure computed again**, such as a day's revenue: replace the day.
- **Rows that change**, such as orders: merge, by their key.
- **A small table**, such as 5,000 products: replace it whole. It's the simplest.

> **More detail.**
>
> - In an interview, name the key that you merge on, and say what happens when the load runs twice.
> - A merge has to look up the rows that it changes. In a large table, limit it to the partitions that the batch touches.
