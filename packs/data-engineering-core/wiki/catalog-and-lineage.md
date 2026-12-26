+++
title = "Catalog and lineage"
topics = ["Quality and operations"]
order = 3
+++

![Quillby has five tables called customers, and the catalog entry of one of them says that reports read that one](visuals/lineage-five.json)

Nobody can use a table that they can't find, or trust one that they can't place. A **data catalog** is the list of the tables, with what is known about each. **Lineage** is the record of which data was made from which.

- **Find it**: search by a word, and see which table is the one to use.
- **Judge it**: who owns it, how fresh it is, what it must not be used for.
- **Trace it**: back to where a value came from, and on to who uses it.

> **More detail.**
>
> - "Not for mail": `warehouse.customers` keeps a [row per version](wiki:slowly-changing-dimensions) of a customer, so Mia, who moved, would get the same mail twice.
> - DataHub and Unity Catalog are two catalogs. dbt can also generate a documentation site for its own project, with the lineage graph.

## What an entry holds

![The entry of warehouse.customers in three parts: technical facts such as columns, operational facts such as the last load, and business facts such as the owner](visuals/lineage-kinds.json)

An entry is useful when it answers what a new colleague would ask. Some of that the database knows, some is left behind by runs and queries, and the rest only people can write. All of it is **metadata**: data about data.

- **Technical**: columns, types, keys.
- **Operational**: when it was loaded, how many rows, who queries it.
- **Business**: what a row is, what a column means, who owns it.
- **Collect the first two by machine.** What people type by hand goes out of date.

> **More detail.**
>
> - To keep the written part true, ask for a description in the same pull request that adds a table, and name an owning team, not one person.
> - An entry can also mark a column that holds personal data, such as an address, so that [access to it](wiki:privacy-and-access) can be limited.

## A wrong number: go upstream

![The report's revenue is too high. Following lineage back, orders is right and products lists blue ink twice](visuals/lineage-upstream.json)

Monday's revenue is €16,000 too high, which is not enough to look strange. Lineage says what the report is built from, so follow the figure back one table at a time, and compare each with what it should say.

- **Upstream** is where data came from. Start at the wrong figure.
- **Compare at each step** with a figure you trust, here the shop's.
- **The fault is where right turns wrong**: `sales` is wrong, `orders` is right, so look at the other input.
- **Then repair and rebuild** the days that the fault touched.

> **More detail.**
>
> - Blue ink sold 2,000 times that Monday at €8 (assumed figures). Counting each sale twice adds €16,000.
> - A [check](wiki:data-quality-checks) that each product is listed once would have stopped this before the report.
> - Lineage says where to look, not what is wrong. Someone still has to query each table.

## Before a change: go downstream

![Country names are to become codes. Lineage shows a report that selects the column, a model that filters on it and a query by hand](visuals/lineage-downstream.json)

The shop wants to store `DE` where `country` now says `Germany`. The column keeps its name and type, so nothing need fail when that ships. List first what is **downstream**: everything made from the column, or reading it.

- **Selected**: the column is copied along, and new values turn up in a report.
- **Filtered or joined on**: no column is made, but rows silently drop out.
- **Outside the project**: a query by hand, a script, a spreadsheet.
- **Then change the readers first**, as with [a rename](wiki:schema-changes-and-contracts#rename-without-breaking-anyone).

> **More detail.**
>
> - dbt's column lineage follows what is in `SELECT`, not joins or filters. Its **table** lineage does show that `french_orders` reads the table: open its query.
> - That column lineage needs an Enterprise plan in dbt's Catalog, or dbt 2 with strict static analysis on your machine.
> - Snowflake's access history (Enterprise Edition) records the columns that a query read, those in `WHERE` too.

## Where lineage comes from

![Lineage from the project's code, from what tasks report and from the queries that ran, with what each of them misses](visuals/lineage-sources.json)

A tool learns lineage from the code of a project, from what tasks report while they run, or from the queries that a warehouse has run. None of them sees everything. Use more than one, and know what each can't see.

- **Code**: dbt draws its graph from `ref` and `source`. A table name typed into the SQL is missing from it.
- **Tasks**: with OpenLineage, a job reports what it read and wrote. A job that reports nothing leaves no arrow.
- **Queries**: a warehouse can record them, those typed by hand too.
- **By hand**: declare what your tools don't see. In dbt, a dashboard that reads your models is declared as an **exposure**.

> **More detail.**
>
> - OpenLineage is an open standard for events about **jobs**, their **runs**, and the **datasets** they read and write.
> - In Airflow every operator can send these events, but only some of them name the data that they read and wrote. A task that runs your own Python doesn't, unless it goes through a hook that reports.
> - Unity Catalog records lineage, down to columns, of queries run on Databricks. BigQuery's lineage is kept 30 days. DataHub collects it through connectors, and can parse logs of queries.
