+++
title = "Transactions vs analytics"
topics = ["Foundations"]
order = 2
+++

![Order 1042 is one row found by its number, and a sum of all revenue reads 100 million rows](visuals/oltp-two.json)

An app's database is built to fetch and change a few rows, quickly, all day long. That is **transaction processing** (OLTP). Questions that add up millions of rows are **analytics** (OLAP), and they ask something else of a database.

## A report can slow down the checkout

![At month end a report reads all 16 GB of sales, and a payment that took 50 ms takes 900 ms](visuals/oltp-report.json)

A young shop often runs its reports on the very database that takes its orders. There the two share one disk, processor and memory. A report that reads everything takes them from the customers, even in PostgreSQL, where reading never blocks writing.

- **A checkout** needs a few rows, found with an [index](wiki:database-indexing), in milliseconds.
- **A report** like this one needs every sale, so an index can't help it skip any.
- **The times** are assumptions. The pattern is what to remember.

> **More detail.**
>
> - A small table hardly shows this. It grows with the data, above all once a report reads much more than the memory already holds.
> - [Foundations](wiki:data-foundations#the-shop-in-these-lessons) shows where the 16 GB come from.

## Two kinds of work

![OLTP and OLAP side by side: who asks, how many sales are read, when they are written and what happens to old values](visuals/oltp-work.json)

The two differ so much that one design rarely serves both well at scale. So many companies copy their data into a second database made for questions, a **data warehouse**, and run the reports there.

- **OLTP**: many small reads and writes by key, for the people using the app.
- **OLAP**: fewer and much larger reads, for people who are deciding something.
- **History**: an app often replaces a value, and a warehouse can keep each old one.

> **More detail.**
>
> - OLTP and OLAP stand for online transaction processing and online analytical processing.
> - A **transaction** is here several reads and changes that succeed or fail together, such as placing an order. "Online" means that someone is waiting for the answer.
> - A warehouse only has the old values that a pipeline saved. It can't bring back what was replaced before anyone copied it. [Change data capture](wiki:change-data-capture) saves every change.
> - An app's database stores each thing once, which makes changes small: [normalization](wiki:data-modeling#normalization-and-denormalization).

## The same question, on both

![Items by country: 16 seconds on the app's database, 1.6 on one warehouse machine, 0.2 on eight](visuals/oltp-bars.json)

A warehouse is quicker here for two reasons. It reads only the columns that the question names, which is [column storage](wiki:row-vs-column-storage). And it can share the work between several machines.

- **Same SQL**: what differs is how much is read, and by how many machines.
- **The price**: the warehouse holds a copy, as old as its last load.
- **One row by its key** is where the app's database wins.

> **More detail.**
>
> - The times assume that each machine reads 1 GB a second from disk, with nothing compressed or already in memory, and that the work splits evenly.
> - BigQuery, Snowflake and Redshift are examples of warehouses.
> - A warehouse that shares work between machines also has to move data between them, which real queries pay for.

## When a read copy is enough

![A read copy follows the shop's database. It answers today's orders, is slow on years, and lacks courier dates and old addresses](visuals/oltp-copy.json)

A **read replica** is a second server that gets every change of the first and answers reads. Run the reports there and they stop using the shop's disk, with no pipeline to build. But it holds the same tables, stored the same way.

- **Enough**: a few reports on the shop's own tables.
- **Not enough**: data from other systems, old values, or sums that stay too slow.
- **It lags**: a change shows up there a little later than on the first server.

> **More detail.**
>
> - PostgreSQL calls such a server a **hot standby**. By default it follows without making the shop wait, typically less than a second behind when it can keep up.
> - A report on it can be cancelled when it has held up incoming changes for 30 seconds, the default, even if it has run for less. Settings trade this against a longer lag or more old rows kept on the first server.
> - How stale an answer may be is a choice of its own: see [levels of consistency](wiki:cap-theorem#levels-of-consistency) in System design.
> - In an interview, start with a replica if it solves the problem, and say what would make you add a warehouse.
