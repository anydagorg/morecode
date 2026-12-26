+++
title = "ETL vs ELT"
topics = ["Foundations"]
order = 6
+++

![Order 1042 goes through ETL, transformed on its own server, and through ELT, transformed inside the warehouse](visuals/elt-orders.json)

Both take data from a source into a warehouse in three steps: [**extract**](wiki:incremental-extraction), **transform** and **load**. They differ in the order of the last two, and so in what the warehouse keeps.

## Why ELT became common

![Keeping 16 GB of raw sales costs $0.34 a month, and 8 machines do in one hour what 1 machine does in 8](visuals/elt-cheap.json)

ELT keeps the raw data and transforms it inside the warehouse. That used to be a luxury. Now storage is cheap, and a cloud warehouse can take more machines for a job and give them back.

- **Cheap storage**: keeping the raw copy costs little.
- **Compute on demand**: many machines for an hour, and no bill for them after.
- **SQL**: analysts can write and change the transforms themselves.

> **More detail.**
>
> - $0.023 a GiB a month is BigQuery's list price for active logical storage in one of its US regions (2026). 16 GB is 14.9 GiB, so about $0.34.
> - BigQuery keeps storage and compute apart and picks the compute for each query itself. A Snowflake warehouse stops when idle and starts again by itself, unless you change that.
> - More machines only help as far as the work splits. The picture assumes that it splits evenly.
> - Warehouses that [read column by column](wiki:row-vs-column-storage) also made transforming inside them much cheaper.

## A definition changes

![Delivery stops counting as revenue: ELT rebuilds €50 from the raw order, ETL has to read the shop again](visuals/elt-redefine.json)

What a number means will change. With the raw data in the warehouse, you change the SQL and rebuild. Without it, you go back to the source, and hope that it still has what you need.

- **ELT**: rebuild from the raw tables, without asking the source.
- **ETL with no raw copy**: extract again, if the old rows are still there.
- **ETL that keeps its raw files** can rebuild too. What counts is the copy.

> **More detail.**
>
> - A source often replaces or deletes old values. Then reading it again gives other numbers, or none.
> - Rebuilding 1,000 days of orders costs compute. Say so before you promise that every old report will change.
> - Tell the people who read the numbers. A past month that suddenly shows less looks like a bug.

## Some work comes before the load

![In order 1042 the email becomes a code and the note with a phone number is removed, before the load](visuals/elt-mask.json)

Some data should never arrive as it is, such as an email or a phone number in a free note. A small transform before the load hides or removes it, and the rest is loaded raw. This is often called **EtLT**.

- **Replace** a value by a code made with a secret key, so you can still join on it.
- **Remove** what nobody needs, such as the note to the courier.
- **The small t** has no business rules. It hides, removes or converts formats.

> **More detail.**
>
> - A plain hash of an email is not enough: anyone can hash likely addresses and compare. Use a keyed hash such as HMAC, and keep the key away from the warehouse's users.
> - Such a code is still personal data under the EU's GDPR, which calls this pseudonymisation: whoever has the key can link it to the person. [Privacy and access](wiki:privacy-and-access#a-hashed-email-is-not-anonymous) shows how.
> - A warehouse can also hide a column when it is read. The real value is then stored there all the same.

## How to choose

![Two questions: must data be hidden first, and can the warehouse do the transforming](visuals/elt-choose.json)

Start with ELT when the warehouse can do the work, as it keeps your options open. Transform before the load when data may not be stored as it is, or when the warehouse is the wrong place for the work.

- **ELT**: definitions change often, and the team knows SQL.
- **EtLT**: the same, with something to hide first.
- **ETL**: work that SQL does badly, or a target that can't transform.

> **More detail.**
>
> - Reading odd binary files, or preparing images, is often done with code, for example in Spark, before anything is loaded.
> - ELT has its own bill: raw data grows, and someone has to decide how long to keep it and [who may see it](wiki:privacy-and-access).
> - Many companies use both, for different sources.
