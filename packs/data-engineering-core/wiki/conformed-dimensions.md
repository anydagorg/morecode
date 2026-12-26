+++
title = "Conformed dimensions"
topics = ["Data modeling"]
order = 5
+++

![Revenue and help desk tickets by country in one table, from two fact tables](visuals/conform-report.json)

Sales, stock and support each have a fact table of their own. One report can compare them only if they describe the same things with the same keys and words. A dimension that several fact tables share in this way is a **conformed dimension**.

## Two teams, two meanings

![A sales report and a help desk report that count customers differently and write countries differently](visuals/conform-mismatch.json)

Teams that build their own tables can easily give one word two meanings, and label one thing in two ways. Their reports then can't be put side by side, however right each one is.

- **Same meaning**: "customer" means one thing, or gets two names.
- **Same values**: `Germany` in one table and `DE` in another don't join.
- **Same keys**: one person has one number, whichever system the row came from.

## One dimension for both

![The fact tables of sales and of tickets both hold keys into one customer table](visuals/conform-shared.json)

Build the customer table once, and let every fact table use its keys. A report can then take revenue from one and tickets from another, and line them up by any column of that table.

- **One owner** loads it and decides what its columns mean.
- **One table**, or copies with the same keys, names and values.
- **A cut-down version** conforms too, such as a category table made from the product table.

> **More detail.**
>
> - A cut-down table takes its words from the full one: the same category names. Targets set by category can then stand beside sales.
> - Dates, products and customers are often shared.
> - Numbers that are compared need one definition too. If two teams treat delivery differently, call their columns by two names, not both `revenue`.

## Drilling across

![A query on sales and a query on tickets, each grouped by country, then joined](visuals/conform-drill.json)

To compare two processes, ask each fact table on its own, grouped by the same columns of the shared dimension. Then join the two small answers. This is called **drilling across**.

```sql
WITH s AS (
  SELECT c.country, SUM(f.revenue) AS revenue
  FROM sales f JOIN customer c ON c.customer_key = f.customer_key
  GROUP BY c.country
), t AS (
  SELECT c.country, COUNT(*) AS tickets
  FROM tickets f JOIN customer c ON c.customer_key = f.customer_key
  GROUP BY c.country
)
SELECT COALESCE(s.country, t.country) AS country,
       COALESCE(s.revenue, 0) AS revenue,
       COALESCE(t.tickets, 0) AS tickets
FROM s FULL OUTER JOIN t ON t.country = s.country;
```

- **Group first, join after**: each side is down to one row for each country.
- **Full outer join**: a country with sales and no tickets stays, and the reverse.
- **The same columns** in both `GROUP BY`s, taken from the shared dimension.

> **More detail.**
>
> - MySQL has no `FULL OUTER JOIN`. Stack the two answers with `UNION ALL`, with a 0 for the number each one lacks, and group by country again.
> - The two fact tables may even be in two databases, as long as both use the same keys and words.

## Don't join fact tables directly

![Three sales and two tickets of one customer make six joined rows, with every amount twice](visuals/conform-fanout.json)

A customer key is on many rows of each fact table. Joining the two tables on it gives every pair of rows, so sums and counts grow with the other table's rows.

- **Rows out** for one customer: their sales rows × their ticket rows.
- **An inner join also loses** a sale with no ticket, and a ticket with no sale.
- **The fix**: add up each table first, then join, as in drilling across.
- **`DISTINCT` is no cure**: two real sales of €8 would be counted once.

> **More detail.**
>
> - In the three tables of [One dimension for both](#one-dimension-for-both), an inner join on the customer returns 6 rows, all Ana's. Ben's sale and Cleo's ticket are gone.
> - A direct join repeats no row when the join key is unique on both sides, such as one row for each order in each table.

## The bus matrix

![Four processes and three dimensions, with a tick where a process uses a dimension](visuals/conform-bus.json)

List the business processes down the side and the dimensions across the top, and tick what each one uses. This **bus matrix** shows what has to be agreed, and helps to plan what to build.

- **A row is a process**, which becomes one or more fact tables.
- **A column with many ticks** is a dimension to get right early.
- **Build one row at a time**: first one that matters and whose data you can get.
- **In an interview**, sketch it when asked to model a whole company.

> **More detail.**
>
> - "Bus" is borrowed from hardware: every process connects to the same dimensions.
> - Quillby's stock snapshot also has a warehouse dimension. It is left out here, as only stock uses it.

## Matching one customer in two systems

![The shop's customer and three contacts of the help desk, matched by rules to the warehouse's keys](visuals/conform-match.json)

A shared dimension has to know that two records are one person. Clean the values, match on what is sure, then on weaker clues, and keep a table of each system's ids beside your key.

- **Clean before matching**: spaces, capital letters, the way a phone number is written.
- **Exact matches first**, on an id or an email address.
- **Prefer a missed match to a wrong one**: a wrong merge mixes two people's data.
- **Keep which rule matched**, so that a bad match can be found and undone.

> **More detail.**
>
> - An order number is a weaker clue than an address: someone can write about a parcel that they sent to a friend.
> - The mail standard treats the part before the @ as case-sensitive, and discourages relying on that. Lower-casing it is a choice to make for your sources.
> - If addresses become codes before the load, as in [ETL vs ELT](wiki:etl-vs-elt), clean them first, so that equal addresses still give equal codes.
> - Matching at scale often scores each pair on name, address and phone, and leaves the doubtful ones for a person to check. [Design a customer 360](wiki:design-customer-360) does this for four systems.
