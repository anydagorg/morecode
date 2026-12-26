+++
title = "Warehouse, lake and lakehouse"
topics = ["Foundations"]
order = 5
+++

![A warehouse keeps tables, a lake any file, and a lakehouse files with a log. They differ in when the schema holds and who bills you](visuals/lake-three.json)

A **data warehouse** is a database for analytics, which keeps tables. A **data lake** is cheap storage for files of any kind. A **lakehouse** is a lake's files with what makes them behave as tables.

- **Warehouse**: such as BigQuery, Snowflake or Redshift. You send it data, then SQL.
- **Lake**: files in object storage such as Amazon S3, read by the engines you pick.
- **Lakehouse**: a lake with a **table format**, such as Delta Lake or Apache Iceberg.
- **Both at once** is common: a lake for everything, a warehouse for reporting.

> **More detail.**
>
> - The lines are blurring. BigQuery and Snowflake can keep tables in Apache Iceberg, and Databricks in Delta Lake or Iceberg.
> - A warehouse's storage may be cheap too. Snowflake keeps its own tables on cloud storage, in a format of its own.
> - A lake takes what a table can't hold well, such as pictures, audio and raw log files.

## Schema on write or on read

![A quantity written as the word two is refused by a warehouse at the load, and found in a lake only when a report reads it](visuals/lake-schema.json)

**Schema on write** checks data as it is stored: it must fit the table. **Schema on read** stores it as it comes, and each reader decides what it means.

- **On write**: bad data stays out, and someone has to deal with it before it is in.
- **On read**: loading is easy, and each reader has to cope with every bad row.
- **Table formats check too**: Delta Lake refuses a write that doesn't fit the table.

> **More detail.**
>
> - A load can also [set bad rows aside](wiki:data-quality-checks#set-bad-rows-aside) and go on. Check what yours does by default.
> - A type check doesn't catch everything. A quantity of 2,000 pads typed by mistake is a fine whole number.
> - Schema on read is handy when nobody knows yet what the data will be used for.

## A folder is not a table

![A report that lists a folder while two jobs write it counts a total that was never true. With a log it sees only finished commits](visuals/lake-half.json)

In object storage each file appears whole, but nothing makes several files appear or vanish together. A table format adds that: a job's changes take effect all at once, when it commits them to the table's record of files, often called the **log**.

- **Commit**: one entry that lists the files added and the files removed.
- **Readers** see the table before a commit or after it, never half of it.
- **Two writers** can't both take the same version. The second checks again, and retries or fails.

> **More detail.**
>
> - This is called **optimistic concurrency**: write the files first, then see whether someone else committed meanwhile. Delta Lake adds the next numbered log file. Iceberg swaps the catalog's pointer to a new metadata file.
> - With open-source Delta Lake on Amazon S3, two clusters that write one table need extra set-up, or writes can be lost.
> - A "folder" in object storage is a shared start of file names.
> - A program that lists the folder and ignores the log also reads files that were removed from the table.

## Data files and a log

![Six files in a folder and a log of three versions, which says that five of the files are the table now](visuals/lake-table.json)

A table format is a set of rules, not a server. The data is ordinary files, mostly [Parquet](wiki:file-formats#inside-a-parquet-file), and more files beside them say which ones are the table.

- **Removed is not deleted**: a removed file stays on disk for a while.
- **The schema** is kept there too, so changing it is a commit like any other.
- **Min and max** of each file are noted, so a query can skip whole files.

> **More detail.**
>
> - **Delta Lake** keeps numbered JSON files in a `_delta_log` folder. A **checkpoint** sums them up now and then, so a reader need not replay them all.
> - **Iceberg** keeps a metadata file that lists **snapshots**. Each snapshot has a manifest list, the list names manifest files, and those name the data files.
> - Iceberg numbers each column, so renaming one rewrites no data.
> - How large the files should be, and in which order the rows, is in [File layout and query tuning](wiki:file-layout-and-tuning).
> - The log says which files are the table. What the table is for, and who owns it, is for a [catalog](wiki:catalog-and-lineage).

## Time travel

![A bad load shows a total 100 times too large. The version before is still readable and is restored. A later clean-up removes the bad load's file](visuals/lake-travel.json)

Old files stay for a while, so you can ask for the table as it was. After a bad load you compare the two, and put the old one back. This reaches only as far back as the files are kept.

- **Read a version**: in Delta Lake, add `VERSION AS OF 3` to the query.
- **Restore** makes an old version current again, without copying data.
- **Clean-up**: Delta's `VACUUM` deletes files removed over 7 days ago, by default.
- **[Not a backup](wiki:failure-and-recovery#a-copy-is-not-a-backup)**: the old versions lie in the same storage as the table.

> **More detail.**
>
> - Delta Lake keeps its log history for 30 days by default, longer than the removed files. Open-source Delta Lake doesn't run `VACUUM` for you, and some platforms do.
> - Iceberg keeps snapshots until they are **expired**, and then deletes the files that no other snapshot uses.
> - To read an old version you need both its log entries and its files.
> - Delta's `RESTORE` writes a new version. Iceberg can point the table back at an old snapshot.

## Raw, cleaned, ready to use

![Order 1042 in three layers: raw rows from the shop and the courier, one cleaned row, and a small table of delivery days](visuals/lake-layers.json)

Keep data in layers. **Raw** holds it as it arrived. **Cleaned** has one row for each thing, in the right types. **Ready to use** holds tables shaped for a question.

- **Raw** is not edited, so the later layers can be built again from it.
- **Cleaned**: types, duplicates and names are settled once, for everyone.
- **Ready to use**: what dashboards and analysts read, with few joins left to do.

> **More detail.**
>
> - Databricks calls the layers bronze, silver and gold. Teams name and count them in their own ways.
> - The same idea works in a warehouse, with a set of tables for each layer.
> - [Transforming data](wiki:transforming-data) builds these layers step by step.
