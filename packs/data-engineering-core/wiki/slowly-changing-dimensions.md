+++
title = "Slowly changing dimensions"
topics = ["Data modeling"]
order = 4
+++

![The A5 pad has a row in Paper and a row in Drawing, and a sale of each day points to its own](visuals/scd-versions.json)

A product moves to another category, or gets a new supplier. For each column of a dimension you decide what happens to the old value, because reports about the past depend on it. This is called handling **slowly changing dimensions**.

## Type 1: write over the old value

![The pad's November sales move from Paper to Drawing when its row is overwritten](visuals/scd-overwrite.json)

The row is updated in place. It is the simplest way, and history changes with it: a report about last November now groups those sales by today's words.

- **Good for a mistake**: a misspelled name should read right everywhere.
- **Also for values nobody follows over time**, such as a phone number.
- **The cost**: last month's report no longer gives what it gave then.

> **More detail.**
>
> - A table of totals built on that column has to be worked out again.
> - A product's name can be type 1 while its category is type 2. A mended typo then goes into old versions as well as the current one.

## Type 2: add a row for each version

![The pad's row in Paper gets an end date, and a new row with a new key holds from that day](visuals/scd-newrow.json)

The old row stays as it was, and a new one takes over from the day of the change. Each has a surrogate key of its own, and the same product code tells that they are one product.

- **Valid from** is the first day a row holds. **Valid to** is the first day it no longer does.
- **No gap and no overlap**: the new row starts where the old one ends.
- **The current row** ends on a far date, such as 31 December 9999.
- **All of a product's history**: pick its rows by the code, not by one key.

> **More detail.**
>
> - A column such as `is_current` makes today's rows easy to pick.
> - The end of the current row may also be left empty. dbt's snapshots do that unless `dbt_valid_to_current` sets a date, and a query on dates then has to allow for it.
> - The pipeline has to notice the change, with [change data capture](wiki:change-data-capture) or by comparing today's rows with the stored ones. A nightly comparison sees only the last of two changes in one day.
> - dbt's snapshots keep history in this form, as `dbt_valid_from` and `dbt_valid_to`. Databricks' `AUTO CDC` can write it too.
> - Want today's category for old sales as well? Add `current_category`, and overwrite it in all rows of the product. This mix is often called type 6.

## A sale keeps the version of its day

![A sale of 30 November gets the pad's old key, and a sale of 1 December the new one](visuals/scd-lookup.json)

The version is chosen when the sale is loaded: the row with the sale's code that held on the sale's day. The sale keeps that key, so no report has to compare dates again.

```sql
SELECT s.order_number, p.product_key
FROM new_sales s
JOIN product p
  ON p.code = s.code
 AND s.sold_on >= p.valid_from
 AND s.sold_on <  p.valid_to;
```

- **`>=` and `<`**: the day of the change belongs to the new row only.
- **Not `BETWEEN`**: it counts both ends, and 1 December would match two rows.
- **One row for each sale**: test it, as a gap loses sales and an overlap doubles them.

> **More detail.**
>
> - A [correction to history](wiki:late-arriving-data#a-correction-splits-a-version) is the case where a sale's key changes later.
> - Where two systems share codes, as Quillby and Lune do, join on the system's name too.
> - A sale that [arrives late](wiki:late-arriving-data#a-late-sale-takes-the-old-version) is looked up in the same way, by the day it was made.

## Type 3: keep the value before in a column

![The pad's row holds Drawing and, beside it, Paper, which a second change would push out](visuals/scd-before.json)

Type 3 adds a column for the old value. Every sale, old and new, can be grouped by either one. It suits a planned change that people want to see both ways for a while.

- **No new row and no new key**, so no fact row changes.
- **Not a history**: a second change throws the first value away.
- **Not by date**: it can't say which category a sale had on its own day.

## Choose for each column

![Five columns of the product table: kept, overwritten, given a new row or given a new column](visuals/scd-choose.json)

A whole table has no single type. Ask of each column what an old report should show after a change, and let the business answer.

- **Type 0**: the first value stays, such as the day a product was first sold.
- **Type 1** for a mistake or a value nobody looks back on, **type 2** when reports need the old one.
- **Type 3** when every sale must be counted in both the old and the new grouping.
- **Write it down** for each column, so that the pipeline and the reports agree.

## When it changes too often

![Each sale points to the customer and to a small table of 12 spending bands](visuals/scd-mini.json)

A column that changes several times a year would add rows to a large dimension each time. Move such columns into a **mini-dimension**: a row for each mix of values, and a key to it in each sale.

- **Few rows**, as amounts are grouped into bands and not kept exact.
- **History comes free**: each sale points to the band of the day it was made.
- **Only sales record it**: a customer who buys nothing leaves no trace of a change.

> **More detail.**
>
> - Some call this type 4.
> - Like a [junk dimension](wiki:dimension-tables#small-flags-share-one-table), it has a row for each mix.
> - To know every customer's band at the end of each month, keep a [periodic snapshot](wiki:fact-tables#events-leave-gaps-snapshots-dont) as well.
> - The extra key costs 8 bytes × 100 million sales = 800 MB before compression.
> - A value measured at each event, such as the price paid, is a [fact](wiki:fact-tables), not a column of a dimension.
