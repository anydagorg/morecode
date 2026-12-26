+++
title = "Cost"
topics = ["Quality and operations"]
order = 6
+++

![An assumed month's bill of €2,060: a warehouse kept awake for a wall screen is €1,260 of it](visuals/cost-month.json)

A data platform bills you for keeping data, for computing on it and for moving it. Look for the largest line first. Quillby's month here is made up, and so are all its prices.

- **Storage**: by size and time, old versions too.
- **Compute**: by the time machines are on, or by the bytes a query reads.
- **Moving data** out of a cloud or between its regions is billed. Into it, usually not.

> **More detail.**
>
> - Prices and billing differ from product to product, and change. Read the price page of the one you use, for your region.
> - Many warehouses bill [storage and compute apart](wiki:warehouse-lake-lakehouse), so each can be cut by itself.
> - Amazon S3, for example, bills what goes out to the internet, beyond a free amount, and what goes to another region. Bytes that come in from the internet move for free, and so do bytes between buckets in one region. The requests are still billed.

## A dashboard nobody looks at

![A wall screen asks every minute all night, so the warehouse never suspends and costs €42, until the refresh is stopped](visuals/cost-dashboard.json)

Where compute is billed by time, as in Snowflake, a warehouse costs money while it is on, busy or not. One short query a minute keeps it on. So ask who looks at each refresh, and stop the ones nobody sees.

- **Billed by time**: the rhythm of the queries matters, more than their number.
- **Billed by bytes read**: every refresh pays again, unless a cache answers.
- **Refresh when someone looks**, or as often as the data changes.

> **More detail.**
>
> - Snowflake bills a running warehouse by the second, with at least 60 seconds each time it starts. It suspends after 10 minutes idle unless you set `AUTO_SUSPEND` otherwise, and resumes by itself on the next query.
> - Billed by bytes at an assumed €5 a TB, the same 840 refreshes cost €0.91 if each reads one day of two columns (216 MB), and €331 if each reads the year (79 GB).
> - BigQuery on demand bills by bytes. A repeated query with the same text is answered from its cache for about 24 hours, at no charge, but not if, for example, the table has changed or has just had streaming inserts, or the query uses `CURRENT_DATE()`.
> - Snowflake keeps a query's result for 24 hours and can return it without running the query again, if, among other things, the text is exactly the same and the data hasn't changed.
> - The picture assumes that each query really runs: new orders arrive all night, so no kept result answers it. The bill above counts the screen's nights only, from 18:00 to 08:00.
> - What a fresher number costs, all day long, is worked out for [a real-time dashboard](wiki:design-realtime-dashboard).

## Read less of the table

![Reading all of a year of clicks costs €1.97, two columns €0.39, and two columns of one day €0.001](visuals/cost-scan.json)

Where you pay for bytes read, as in Amazon Athena, the cheapest byte is a skipped one. Ask for the [columns you need](wiki:row-vs-column-storage) and filter on the column that names the folder.

- **No `SELECT *`** on a wide table.
- **Filter on the [partition](wiki:file-layout-and-tuning)**, so that other folders are not read.
- **`LIMIT` is no filter**: in BigQuery on demand it saves nothing without clustering.

> **More detail.**
>
> - Athena counts the bytes read from the files, after compression, with at least 10 MB a query. BigQuery on demand counts the size of the values in the columns you select, uncompressed.
> - A report that runs every hour runs 720 times a month: €1,418 with `SELECT *` over the year, and under €1 with one day of two columns.
> - A filter saves only if it matches how the table is laid out: folders, partitions or a sort order.

## A cluster that stops by itself

![Two clusters of 10 machines after one query on Friday: by Monday the one left running costs €192 and the one that stops costs €3](visuals/cost-cluster.json)

A cluster is billed until it stops, whether it works or waits. People forget. Set every cluster and warehouse to stop when it has been idle for a while, and to start again when needed.

- **Auto-stop** on everything that people start by hand.
- **A cluster for one job** ends with the job.
- **The price of stopping**: the next start takes a while, and its cache is cold.

> **More detail.**
>
> - Check the default, as it differs. Databricks SQL warehouses stop by default after 10 idle minutes (serverless) or 45 (pro and classic). A Databricks cluster made through the API with no `autotermination_minutes` never stops by itself.
> - Stopping and starting every few seconds saves little where each start has a minimum charge.
> - An alert on spend catches what a rule missed. Send it to whoever can stop the thing.

## Hot, cool and archived data

![Amazon S3 classes with their shortest paid time and wait, and a year of raw clicks at €32 hot and €1.60 archived](visuals/cost-tiers.json)

Data that is rarely read can sit in a cheaper class. It costs less to keep and more to read, and some classes charge for a shortest time or make you wait hours.

- **Hot**: read often. Dearest to keep, and nothing to wait for.
- **Cool**: read now and then. A fee for each read, 30 days paid at least.
- **Archive**: kept in case. Restore it first, which can take hours.

> **More detail.**
>
> - These are Amazon S3's classes. Deep Archive restores within 12 hours by default, Glacier Flexible Retrieval in minutes to hours. Azure and Google Cloud have classes like these, with other names and times. Google Cloud's need no restore.
> - Delete or move an object before the minimum is over and you pay the rest of it anyway.
> - Small files make cold classes worse: Standard-IA charges at least 128 KB for each. [Compact them](wiki:file-layout-and-tuning) first.
> - BigQuery charges about half to store a table or partition not changed for 90 days, by itself. Reading it doesn't reset the clock.

## A table nobody reads

![Three tables unread for over 90 days: an old export nobody needs, a yearly report's table and a test with no owner](visuals/cost-unused.json)

Not read lately is a question, not an answer: a yearly report reads its table once a year. Find out who needs it before it goes, and keep a way back for a while.

- **Look further back** than 90 days: over a year, if you can.
- **Ask the owner**, and check what is [built on it](wiki:catalog-and-lineage#before-a-change-go-downstream).
- **Weigh the saving**: a 200 MB table costs under 1 cent a month.
- **Personal data** that nobody needs should go, whatever it costs to keep.

> **More detail.**
>
> - At €20 a TB a month, 200 MB is €0.004. An hour of an engineer costs thousands of times that.
> - Query history has an end too: BigQuery's jobs view holds 180 days, Snowflake's access history (Enterprise Edition) 365.
> - To retire a table, take away the right to read it first. Whoever still needs it will say so, and nothing is lost yet.

## Give every cost an owner

![The month's lines with their team tags, and who pays when the data team takes what has no tag](visuals/cost-tags.json)

A bill that belongs to everyone is nobody's to cut. **Tag** each warehouse, cluster, job and bucket with its team, and show each team its share. What can't be tagged needs a rule.

- **Tag when it is made**, not afterwards.
- **A shared warehouse**: tag each query or job with who sent it.
- **What has no tag**: one team takes it, or it is split by use.
- **Watch each team's line** and ask when it jumps.

> **More detail.**
>
> - In AWS a tag counts in the bill only once you activate it for cost allocation, and some costs can't be tagged.
> - Snowflake can sum credits by tags on warehouses and users, and by a query tag where a warehouse is shared. BigQuery has labels on jobs and datasets.
> - Don't chase every euro. A day of work to save €2 a month takes many years to pay back.
