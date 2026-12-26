+++
title = "Foundations"
topics = ["Foundations"]
overview = "Where a company's data lives, how it is stored, and how it gets there"
+++

![One sale goes from the shop's database, through pipelines and a warehouse, to a dashboard](visuals/data-map.json)

Data engineering takes the data a company makes and brings it to the people who ask questions of it. The tables have to be right, on time and quick to read.

- **Where data comes from**: the app's own database, clicks, files from partners.
- **What moves it**: pipelines, which copy it, clean it and join it.
- **Where it ends up**: a store made for questions about millions of rows.

> **More detail.**
>
> - In an interview you explain these choices, model tables and design a pipeline from end to end.
> - Foundations is about the pieces and the words. The topics after it take one piece each.
> - The lessons name products as examples. You can follow every one of them without having used any.

## The shop in these lessons

![Quillby's numbers: 40,000 orders and 100,000 sales a day, and 100 million sales kept](visuals/data-quillby.json)

**Quillby** is a made-up online shop for pens, ink and paper. Its numbers are assumptions, chosen so that you can work everything out in your head.

- **A sale** is one product in one order. It is one row of the `sales` table.
- **The table** has 20 columns: the day, the country, the product, the quantity and so on.
- **Its size** is 16 GB, at 8 bytes for each value and before any compression.

> **More detail.**
>
> - Quillby sells in 10 countries. It has 2 million customers and 5,000 products.
> - 100 million rows × 20 columns × 8 bytes = 16 billion bytes. One column is 800 MB.
> - Real values are not all 8 bytes long. An average is enough to compare two designs, as in [back-of-the-envelope estimation](wiki:back-of-the-envelope).

## What these lessons cover

- [What a data engineer builds](wiki:data-engineer-role): the stages data goes through, who does what, and what makes a pipeline good.
- [Transactions vs analytics](wiki:transactions-vs-analytics): why the app's database is not the place for every question.
- [Row vs column storage](wiki:row-vs-column-storage): why a sum over millions of rows wants another kind of store than a checkout.
- [File formats and schema evolution](wiki:file-formats): what is inside CSV, JSON, Avro and Parquet, and how a schema changes without breaking readers.
- [Warehouse, lake and lakehouse](wiki:warehouse-lake-lakehouse): where data is kept, and what turns a folder of files into a table.
- [ETL vs ELT](wiki:etl-vs-elt): transform the data before it reaches the warehouse, or inside it.
