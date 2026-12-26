+++
title = "Schema changes and data contracts"
topics = ["Pipelines"]
order = 7
+++

![The shop renames a column, the night's copy goes through without an error, and Wednesday's revenue is empty in the morning](visuals/contract-rename.json)

The tables that a pipeline reads belong to other teams, who change them for good reasons of their own. A **schema** is a table's columns and their types. A change to it can break something far away.

- **Producer**: who makes the data, here the team of the shop.
- **Consumer**: who reads it, here the data team.
- **The worst break is quiet**: every task succeeds and a figure is wrong.

> **More detail.**
>
> - A query that names a column that is gone fails, which is loud. A copy that takes every column, adds new ones and leaves missing ones empty goes on quietly.
> - Older orders that changed that day come again without `total` too. A day that is rebuilt from them shows too little.

## Kinds of change

![A column added, renamed, retyped or given a new meaning, and what the pipeline sees of each](visuals/contract-kinds.json)

Changes differ in how much they break, and how loudly. An added column is usually harmless. A new name breaks readers, and a new type often does. A new meaning under the same name breaks them without any error.

- **Added**: safe for a reader that names the columns it takes.
- **Renamed or removed**: the old name gives an error, or nothing at all.
- **Retyped**: text where a number was can fail a load or a sum.
- **New meaning**: only a [check on the values](wiki:data-quality-checks), or a person, will notice.

> **More detail.**
>
> - An added column can still break a load that matches columns by their position, as a CSV load may.
> - Other changes to think of: a column that may now be empty, or a new value such as a status `returned`.
> - Files can let old and new programs read each other's data: see [safe and breaking changes](wiki:file-formats#safe-and-breaking-changes).

## A data contract

![A contract for orders with its schema, meaning, freshness, owner and notice of changes](visuals/contract-says.json)

A **data contract** is an agreement between the producer and the consumers of some data: what it holds and means, how fresh it is, who answers for it and how it may change. Keep it in a file, beside the code.

- **Schema**: names, types, and what may be empty.
- **Meaning**: what a value counts, and in which unit.
- **Freshness**: how soon new data is there.
- **Owner**: who to ask, and who tells you of a change.

> **More detail.**
>
> - It can start as a page of text. A file that a program reads lets a check enforce part of it.
> - Put in it only what consumers rely on. Each promise limits what the producer may change.

## Check before it ships

![A check in the shop's repository finds that a rename takes away a promised column, and fails before the change is merged](visuals/contract-check.json)

A contract helps most when it stops a change before it is live. The producer's own tests compare each proposed schema with it, so the person who makes the change hears first.

- **It fails** when a column in the contract is removed, renamed or retyped.
- **It lets through** an added column.
- **It can't read meaning**: names and types can be right and the figure wrong.

> **More detail.**
>
> - **dbt** has model contracts: with `contract: {enforced: true}` a model lists every column's name and type, and its build fails if the query gives something else, an extra column too. A constraint such as `not_null` is enforced where the platform can; many cloud warehouses don't enforce `primary_key` or `unique`.
> - A dbt contract is about a model that dbt builds, not about the source tables that feed it.
> - For events in Kafka, a **schema registry** can refuse a new schema that isn't compatible. Confluent's default, `BACKWARD`, means that a reader with the new schema can read data of the last one. `FORWARD` is the other way round, and `FULL` is both.
> - Compatible means readable, not right. In Avro, renaming a field that has a default passes even `FULL`, and a reader of the old name gets its default.

## Rename without breaking anyone

![total becomes goods_total: the app writes both, the two readers move one at a time, and total is dropped last](visuals/contract-expand.json)

When a column does have to change, take three moves: **expand** by adding the new column beside the old one, **migrate** every reader, then **contract** by removing the old one. Nothing is renamed in place.

- **Expand**: write both, and fill in old rows, in the copies too.
- **Migrate**: move the readers one at a time.
- **Contract**: when [none reads the old column](wiki:catalog-and-lineage), stop writing it, then drop it.

> **More detail.**
>
> - It is also called **parallel change**, and may take days or weeks. While both columns are written, a reader can be moved back.
> - Old rows that are filled in at the source may not reach the warehouse: a [query on `updated_at`](wiki:incremental-extraction#copy-only-what-changed) sees only rows whose time moved.
> - There, a model can read `COALESCE(goods_total, total)`, which takes `total` where `goods_total` is empty.

## One layer that takes the blow

![Without a view, a rename breaks three models. With a view between, only the view changes](visuals/contract-layer.json)

Let one layer, and not every model, read the raw table. A view there gives each column the name that the models expect. When the source renames a column, you change the view and the models don't notice.

```sql
CREATE VIEW clean_orders AS
SELECT order_id,
       COALESCE(goods_total, total) AS total  -- after the rename
FROM raw_orders;
```

- **One place** knows the names that the source uses.
- **It names each column** it takes, and never `SELECT *`.
- **It won't notice a new meaning**: the new numbers pass straight through.

> **More detail.**
>
> - The view shows only the names. It is part of the [cleaned layer](wiki:transforming-data), which also keeps one row for each order.
> - The producer can do the same at the source: offer a view or an API that it promises to keep, and change its tables behind it.
> - In an interview, say who is told, what fails first, and how the old and the new live side by side.
