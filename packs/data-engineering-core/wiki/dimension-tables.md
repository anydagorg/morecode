+++
title = "Dimension tables"
topics = ["Data modeling"]
order = 3
+++

![One product row: a key for the joins, the shop's own code, and words to filter and group by](visuals/dim-product.json)

A dimension table describes one kind of thing, such as products. It has two sorts of keys, and then as many useful words as you can give it, because people can ask only by the words that are there.

- **Surrogate key**: a number the warehouse made up. The fact table joins on it.
- **Natural key**: the code the shop itself uses for the product.
- **Attributes**: the words and labels to filter and group by.

> **More detail.**
>
> - Write words and not codes: "Pens" and not "CAT-04". The label then reads the same in every report.
> - A number can be an attribute. The width of a nib, 0.7 mm, describes the pen, and nobody adds it up. It belongs in the dimension, even if you filter by it. A number measured at each sale, such as revenue, is a fact.
> - The category is repeated in 250 products. That is fine in a [star](wiki:grain-and-star-schema#star-snowflake-or-one-wide-table).

## A key of the warehouse's own

![Two shops use code 1007 for a pen and for red ink, and a surrogate key keeps the two apart](visuals/dim-keys.json)

Codes from a source system can clash, change or be used again years later. A surrogate key belongs to the warehouse, so none of that reaches the fact table.

- **It means nothing.** Nobody should read the category or the shop out of it.
- **The natural key stays** in the dimension, with the name of its source, to look rows up by.
- **The cost** is that lookup, for every dimension, each time facts are loaded.

> **More detail.**
>
> - A counting number is short, 4 or 8 bytes, and quick to join on. A code from a source can be a long text.
> - Some teams compute the key as a hash of the source and the code. Every load then gets the same key with no lookup, but the key is longer. The `generate_surrogate_key` macro of the dbt-utils package does this.
> - One customer in two systems should still get one key: see [Conformed dimensions](wiki:conformed-dimensions#matching-one-customer-in-two-systems).
> - A surrogate key also lets one product have several rows, [one for each version](wiki:slowly-changing-dimensions#type-2-add-a-row-for-each-version) of it. The natural key alone can't tell those apart.

## Dates, already worked out

![Four days with their weekday, holiday and fiscal quarter](visuals/dim-date.json)

A date dimension has one row for each day, written years ahead. It holds what a company knows about a day and a database doesn't: its holidays, its sales weeks, its fiscal year.

- **One place** decides what "Q4" means, and not every report by itself.
- **Small**: the ten years from 2024 to 2033 are 3,653 rows.
- **The key** is often the date as a number, `20261102`. It is the usual exception to keys without a meaning.

> **More detail.**
>
> - Quillby's fiscal year begins on 1 February. That is an assumption, but many shops do keep January with the Christmas season.
> - Holidays differ from country to country. Quillby sells in 10, so it needs a column for each, or a table of holidays by country.
> - The time of day goes in a column of the fact table, or in a small dimension of its own. With a row for each minute, the date table would be 1,440 times as long.

## One table in several roles

![Order 1042 has two date keys, and both lead to the same date table under different names](visuals/dim-roles.json)

An order has a date on which it was placed and one on which it was sent. In [`order_progress`](wiki:fact-tables#a-row-that-is-filled-in), the table with a row for each order, both lead to the same `date` table. It is joined twice, under two names.

```sql
SELECT placed.weekday, COUNT(*)
FROM order_progress o
JOIN date placed ON placed.date_key = o.placed_key
JOIN date sent   ON sent.date_key   = o.sent_key
WHERE sent.weekday = 'Wednesday'
GROUP BY placed.weekday;
```

- **One table** to load and to correct, however many roles it has.
- **A name for each role**, or a report shows two columns called `weekday`.
- **Not only dates**: an airport is where a flight leaves from, and where another lands.

> **More detail.**
>
> - This is called a **role-playing dimension**. A view for each role gives its columns clear names, such as `placed_weekday`.
> - A single join on both keys at once would keep only the orders placed and sent on the same day.
> - Power BI lets only one relationship between two tables be active at a time, so there it is common to load a copy of the table for each role.

## Small flags share one table

![Three flags take three columns in every sale, or one key to a table of 12 rows](visuals/dim-junk.json)

A sale has a few flags that fit no other dimension: the channel, the way to pay, a gift or not. Put them together in one small table, called a **junk dimension**.

- **One key** in the fact table replaces all the flags.
- **Few rows**: 2 channels × 3 ways to pay × 2 = 12.
- **Not for everything**: the rows multiply, so keep columns with many values out.

> **More detail.**
>
> - Three columns of 8 bytes for 100 million sales are 2.4 GB before compression, and one is 0.8 GB. In a column store such flags compress very well, so the tidy table matters more than the bytes.
> - You can write all 12 rows ahead. When there could be very many mixes, add a row only when a mix first turns up.
> - A coupon code with 100,000 values as a fourth column could make 1.2 million mixes. It wants a dimension of its own.

## A number with no table

![An order dimension would hold only the order number, so the number stays in the fact table](visuals/dim-order.json)

Once the day, the customer and the offer have their own tables, an order has nothing left but its number. Keep it as a plain column of `sales`: a **degenerate dimension**.

- **It groups** the sales of one order.
- **It counts orders**: `COUNT(DISTINCT order_number)`.
- **It leads back** to the order in the shop's own system.

> **More detail.**
>
> - Invoice, ticket and tracking numbers are often kept the same way.
> - If two shops give out the same order numbers, keep the shop beside the number, or make a key as for products.
> - If something is left that describes only the order, such as a note to the courier, then a table for it can make sense.

## A row for "unknown"

![A sale without a customer key is lost in the join, and kept when the dimension has a row for unknown](visuals/dim-unknown.json)

A guest has no customer row, and an inner join drops sales whose key is empty. Give every dimension a row for "unknown", and let those sales point to it.

- **Totals agree**, whether or not a report asks for the customer.
- **"Unknown" shows up** in the report, so people see how much is missing.
- **More than one** can help: "unknown", "not applicable", "not yet".

> **More detail.**
>
> - A customer who has a number but no details yet is another case, with [a row of its own](wiki:late-arriving-data#a-sale-before-its-customer).
> - Common keys for such rows are 0 and negative numbers like -1. Which one doesn't matter, as long as every dimension uses the same.
> - A `LEFT JOIN` keeps the sale as well, but every report has to remember it, and it shows an empty name.
> - The "not yet" of an order that is not sent is such a row, in the date dimension.
