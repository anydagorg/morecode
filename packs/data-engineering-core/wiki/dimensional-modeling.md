+++
title = "Data modeling"
topics = ["Data modeling"]
overview = "Tables that are easy to ask: facts in the middle, dimensions around them"
+++

![A question about ink in Germany in November, and the table that answers each of its words](visuals/modeling-map.json)

Data modeling decides which tables a warehouse has, and what one row of each stands for. A good model makes the usual questions short to write and hard to get wrong.

- **Facts** are the numbers: how many, how much, how long.
- **Dimensions** are the words around them: which product, which day, whose order.
- **The grain** says what one row is. Every design starts with it.

> **More detail.**
>
> - This way of designing tables is called **dimensional modeling**.
> - An interview often gives you a business and asks for its tables: "model the sales of a shop", "model the rides of a taxi app".
> - [Data modeling](wiki:data-modeling) in System design is about the database behind an app. This section is about tables made for questions.

## The shop in these lessons

![Order 1042 is three sales for €50, three of the 100 million in Quillby's tables](visuals/modeling-quillby.json)

The lessons go on with [Quillby](wiki:data-foundations#the-shop-in-these-lessons), the made-up shop for pens, ink and paper. One order runs through them all: number 1042, with two pens, one ink and four pads.

- **A sale** is one product in one order. Order 1042 is three sales.
- **A sale brings in €10** on average, so Quillby takes €1 million a day.
- **Two warehouses**, in Berlin and Lyon, hold the 5,000 products.

> **More detail.**
>
> - In Foundations, `sales` was one table of 20 columns. Here we split it into a fact table and its dimensions.
> - The products are in 20 categories of 250 products each, and the customers are spread evenly over 10 countries. Real shops are not that even, but the sums stay easy.

## What this section answers

- [Grain and the star schema](wiki:grain-and-star-schema): what one row is, and how a table of numbers gets its words.
- [Fact tables](wiki:fact-tables): events, snapshots, and which numbers you may add up.
- [Dimension tables](wiki:dimension-tables): keys, dates, flags, and a row for what you don't know.
- [Slowly changing dimensions](wiki:slowly-changing-dimensions): what happens to the old value when a row changes.
- [Conformed dimensions](wiki:conformed-dimensions): one customer and one product for every fact table.
- [Late-arriving data and bridge tables](wiki:late-arriving-data): rows that come late or early, and rows with two owners.
