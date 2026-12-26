+++
title = "Privacy and access"
topics = ["Quality and operations"]
order = 5
+++

![One table of personal data, read by an analyst and by support, and Mia asking to be taken out of it](visuals/privacy-map.json)

A data platform holds facts about people, and many people and jobs read it. Decide what each one sees, and how a person's data is removed again. This isn't legal advice: someone with that job decides what must be kept or deleted.

- **Know** which columns hold personal data.
- **Show** each reader no more than their work needs.
- **Remove** a person's data from every place that holds it.

> **More detail.**
>
> - Settle what you may collect at all, and for how long, with whoever answers for it. Data that was never collected needs none of the work below.

## What counts as personal data

![The columns of shop.customers and shop.orders, each with how it tells who a row is about](visuals/privacy-columns.json)

**Personal data** is any information about a person who can be identified, directly or indirectly. Dropping the name isn't enough: an order that points at a customer is about that customer.

- **By itself**: a name or an email.
- **With other data**: a customer id, or a birth date and a city.
- **Free text** can hold anything, such as a phone number in a note.
- **Tag at the source**: whoever adds a column marks it, and [the catalog](wiki:catalog-and-lineage#what-an-entry-holds) shows it.

> **More detail.**
>
> - That is the EU's GDPR, in Article 4(1). A name, an identification number, location data and an online identifier are among its examples. Other laws draw the line in other places.
> - Some kinds, such as health or religion, have stricter rules under the GDPR (Article 9).
> - A tag hides nothing by itself. It is for the rules that act on it, and for finding the column later.

## Mask, hash, tokenise or encrypt

![Mia's email masked, hashed, turned into a token and encrypted, and what each way needs to get it back](visuals/privacy-hides.json)

All four keep an email from a reader. Ask of each whether the value can be got back, and by whom. That decides what a stolen copy is worth.

- **Masking** changes what a reader is shown. The table keeps the value.
- **Hashing** can't be calculated backwards, but a guess can be tested.
- **A token** is a stand-in. A protected table, the **vault**, maps it back.
- **Encryption** is undone by whoever has the key.

> **More detail.**
>
> - To join two tables on a hidden value, the same email must give the same output each time. A hash does. Tokens and encryption can be set up to do it, or not.
> - Masking can also be written into a copy, for a test system. From that copy it can't be undone.
> - BigQuery and Snowflake encrypt what they store by themselves. That guards a lost disk or a stolen file, not against someone who may run a query.
> - To keep an email out of the warehouse altogether, change it [before the load](wiki:etl-vs-elt#some-work-comes-before-the-load).

## A hashed email is not anonymous

![A stored hash is matched by hashing a list of emails one by one, until a secret key stops the match](visuals/privacy-hash.json)

The same email always gives the same hash. So whoever has a list of emails can hash the list and compare, and needs nothing else. What you add to the hash decides who can do that.

- **Plain hash**: anyone who has a list of likely emails.
- **Salt** stored beside each row: the same, but one row at a time.
- **Secret key** (HMAC): only whoever has the key. Keep it from readers.
- **Still personal data** under the GDPR, with a secret key too.

> **More detail.**
>
> - A salt is a random value added before hashing. It is not secret: it only means that one pass over the list no longer serves every row.
> - GDPR Recital 26: data that could be linked to a person again with additional information is information about an identifiable person. It calls this **pseudonymisation**, which by Article 4(5) needs that information, such as the key or the vault, to be kept apart and protected.
> - Lists of email addresses aren't hard to get, so don't count on the list to be the obstacle.
> - A new key gives new codes, and they no longer join with the old ones.

## Row and column rules

![The same query gives an analyst masked emails and gives support for France one row, and a copy of the table gives the analyst everything](visuals/privacy-roles.json)

Everyone queries the same table, and the database applies rules to the role that asks. They decide which rows come back and what each column shows. The stored values stay as they are.

- **Row rule**: which rows a role gets, such as one country's.
- **Column rule**: whether a role sees a column's values or a mask.
- **A copy holds values**: made with full rights, it needs rules of its own.
- **A small group** gives people away: an average over one order is that order.

> **More detail.**
>
> - BigQuery, Snowflake (Enterprise Edition) and Databricks have both kinds of rule. PostgreSQL has row security, which a table's owner normally passes by, and a superuser always.
> - Snowflake and Databricks can also attach a mask to a tag and set it for a whole schema, so that new tables are covered.
> - Snowflake's aggregation policies and BigQuery's aggregation thresholds refuse groups smaller than a size you set.
> - Two allowed totals can give one person away by subtraction: all of France, and all of France but one.

## Delete my data

![Mia's data is deleted from the shop, the warehouse, the copies and the raw files, stays in old versions until 12 April and in backups until 10 May](visuals/privacy-delete.json)

In a table format a delete writes new files, or a note that the row is gone. The old files stay until a clean-up, and backups often longer. So a deletion has a last date, weeks away.

- **Find every copy** with [lineage](wiki:catalog-and-lineage), tags and by asking.
- **Delete at the source first**, then everything made from it.
- **Clean up [old versions](wiki:failure-and-recovery#a-copy-is-not-a-backup)**: `VACUUM`, or expiring snapshots.
- **Backups**: keep them short, note each request, delete again after a restore.

> **More detail.**
>
> - With deletion vectors, a `DELETE` in Delta Lake only marks the row. `REORG TABLE … APPLY (PURGE)` rewrites the files, and `VACUUM` then removes the old ones, after 7 days by default. Iceberg keeps old files until their snapshots are expired.
> - BigQuery, and Snowflake for its permanent tables, keep deleted data 7 more days in a **fail-safe**, after [time travel](wiki:warehouse-lake-lakehouse#time-travel). You can't query it or shorten it.
> - A dimension that keeps history has [a row per version](wiki:slowly-changing-dimensions) of a person, and each of them has to go. Whether the sales that point at those rows may stay is for whoever answers for the data.
> - In [a log](wiki:logs-and-kafka), old events leave when their retention is over. A compacted topic needs a tombstone for the key, and removes the old values some time later.
> - Another way is to encrypt each person's values with a key of their own, and to throw the key away. Every copy of those values then holds bytes that nobody can read. It has to be planned before the first row is stored.
> - What must be kept for a legal reason, such as an invoice for tax, is not deleted because someone asks. Under the GDPR an answer is due within a month, which can be extended (Article 12(3)). How backups fit in is less settled: the European Data Protection Board's 2026 report on erasure asks for more guidance.
> - In the designs: the [orders pipeline](wiki:design-orders-pipeline) keeps every change, so a person's values have to go from all three of its tables. In [clickstream analytics](wiki:design-clickstream), their rows go from `clicks` and `sessions`. For the [bank](wiki:design-bank-balances), ask first which rules say what stays.

## Least privilege

![Roles of people with what each may see, and jobs with what each may do, each job with an account of its own](visuals/privacy-least.json)

Give each person and each job only what its work needs. Then a stolen password or a bad script can harm only that much. Jobs need this as much as people, for nobody watches them run.

- **Grant to roles**, and put people in roles.
- **An account for each job**, not a person's, and not shared.
- **No shared keys**: take short-lived credentials where a platform gives them.
- **Review** who still needs what, and remove the rest.

> **More detail.**
>
> - The name for this is **least privilege**: the minimum rights that the task needs.
> - Google Cloud advises a service account for each application, and another way than service account keys where there is one.
> - Keep a record of who read what, so that a question after an incident has an answer.
