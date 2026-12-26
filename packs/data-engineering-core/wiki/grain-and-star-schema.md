+++
title = "Grain and the star schema"
topics = ["Data modeling"]
order = 1
+++

![One row of sales, with keys to the tables of dates, products, customers and promotions](visuals/star-sales.json)

A **star schema** has one **fact table** of numbers in the middle, and a **dimension table** on each side with the words that describe them. [Quillby](wiki:dimensional-modeling#the-shop-in-these-lessons) keeps its sales this way.

- **The fact table** is long and narrow: keys and numbers, 100 million rows.
- **A dimension** is short and wide: one row for each product, with all we know of it.
- **A key** in the fact table leads to one row of a dimension.

> **More detail.**
>
> - The name comes from the drawing: the fact table is the centre, the dimensions are the points.
> - `sales` has 10 columns. Besides the eight drawn here, there is the `discount` and a key to [a few flags](wiki:dimension-tables#small-flags-share-one-table).
> - A row is found again by its order number and its product, as no order at Quillby lists a product twice.
> - Warehouses rarely check the keys for you. BigQuery, Redshift, Databricks and Snowflake's standard tables let you declare a foreign key and don't enforce it, so the pipeline has to [test it](wiki:data-quality-checks#what-to-check).

## Four steps, in this order

![The process, the grain, the dimensions and the facts of Quillby's sales, chosen one after the other](visuals/star-steps.json)

Design a star in four steps: process, grain, dimensions, facts. The grain comes before the columns, because it decides which of them fit.

- **Process**: something that happens and leaves data, such as an order or a delivery.
- **Grain**: one row in plain words, "one product in one order".
- **Dimensions**: all that has a single value for such a row.
- **Facts**: the numbers measured for such a row.

> **More detail.**
>
> - In an interview, say the grain aloud before you draw a column. Many weak answers start with a list of columns.
> - Model the process and not the department. Marketing and finance both ask about sales, and should get the same numbers from the same table.
> - Does a column not fit the grain? Then it belongs to another table, or the grain was wrong. Going back a step is normal.

## The finest grain answers the most

![Order 1042 kept for each product, for each order and for each day](visuals/star-grain.json)

Keep the smallest thing the process records. You can always add small rows up, and never split a total again.

- **Fine**: by product, customer, order or day, and by several of them at once.
- **Coarse**: far fewer rows, and fewer questions it can answer.
- **Both**: a table of daily totals can sit beside the fine one, to make a dashboard quick.

> **More detail.**
>
> - The finest grain is called **atomic**: it can't be divided any further.
> - 100,000 sales a day for 1,000 days make 100 million rows. An order has 2.5 sales on average, so a row for each order makes 40 million.
> - A table of totals is an **aggregate**. Build it from the fine table, so that the two agree.

## One grain in each table

![A row with the total of order 1042 beside its three products makes the revenue come out twice](visuals/star-grains.json)

Every row of a fact table has to mean the same thing. If one row is a product and the next a whole order, a plain `SUM` counts the same money twice.

- **Totals** go in a table of their own, or are worked out when asked.
- **A charge for the whole order**, like its delivery fee, doesn't belong on each of its lines.
- **Share it out** over the lines, or keep it in a table with one row for each order.

> **More detail.**
>
> - Order 1042 pays €6 for delivery. Written on each of its three rows, it adds up to €18.
> - Shared out by revenue, the pens at €30 of €50 get €3.60, the ink €0.96 and the pads €1.44. That makes €6 again, and delivery can be asked by product.
> - How to share a charge is for the business to decide.
> - The same thing happens in a query: join orders to their lines, and the order's own numbers repeat on every line.

## A question is filters and a sum

![Filters on date, product and customer leave 15,000 of 100 million sales, which make €150,000](visuals/star-question.json)

Most questions to a star have one shape: pick rows by the words of the dimensions, then add up numbers of the fact table.

```sql
SELECT SUM(s.revenue)
FROM sales s
JOIN date d     ON d.date_key = s.date_key
JOIN product p  ON p.product_key = s.product_key
JOIN customer c ON c.customer_key = s.customer_key
WHERE d.month = '2026-11' AND p.category = 'Ink' AND c.country = 'Germany';
```

- **`WHERE`** takes the words to filter by.
- **`GROUP BY`** takes the words to split by: "for each brand", "by weekday".
- **Another question** is often another column of the same dimensions, with the same joins.

> **More detail.**
>
> - 30 days × 100,000 sales = 3 million. One category of 20 leaves 150,000, and one country of 10 leaves 15,000.
> - The database chooses its own order of work. A common way is to read the small dimensions first, and use the keys they find to drop rows of the fact table early, or to skip parts of it.

## Star, snowflake or one wide table

![The category of a product in a star, in a snowflake and in one wide table, with the joins and the size of each](visuals/star-shapes.json)

Start with a star. A **snowflake** splits its dimensions into more tables, and **one wide table** has the dimensions' columns in every row.

- **Star**: one join to each dimension. It repeats "Ink" 250 times, which costs next to nothing.
- **Snowflake**: each word is stored once, but questions need more joins.
- **One wide table**: no joins and easy to use, but a changed word is changed in millions of rows.

> **More detail.**
>
> - The sizes are before compression, with 8 bytes for each value. The star is 10 columns × 100 million sales = 8 GB, and 10 columns × 2 million customers = 0.16 GB. The wide table is `sales` as Foundations had it: 20 columns, with only those words that questions use most.
> - In a [column store](wiki:row-vs-column-storage#equal-values-shrink) the wide table shrinks a lot, as its words repeat, and a query reads only the columns it names. Size is then a weak reason against it. Changes and mixed grains are better ones.
> - A common mix is a star as the base, and a wide table built from it for one team or one dashboard.
> - A snowflake makes sense when one part is large, or when several dimensions share it.
> - Databricks advises against heavily normalized models, and says star and snowflake schemas perform well there. Google calls star schemas "typically optimized" for analytics, and says that BigQuery may gain little if you flatten them further.

## From the shop's tables to a star

![Revenue by category and country takes seven tables in the shop's database and three in the star](visuals/star-normalized.json)

The shop's database is **normalized**: it stores each thing once, so a change is one small write. A star repeats some words on purpose, so that a question needs few joins.

- **For writing**: one address, one row, no copies to keep in step.
- **For reading**: the country is already in the customer's row.
- **The pipeline** follows the chain to the country and the category once, when it loads, and not in every question.

> **More detail.**
>
> - [Normalization](wiki:data-modeling#normalization-and-denormalization) is explained in System design.
> - The star here has only the tables this question needs. The dates and promotions are there for others.
> - A shop's database holds many processes: orders, returns, deliveries, stock. Each becomes a fact table of its own, and they [share dimensions](wiki:conformed-dimensions).
> - A whole star, from the questions to the nightly load: [Design a retail sales warehouse](wiki:design-retail-sales).
