+++
title = "What a data engineer builds"
topics = ["Foundations"]
order = 1
+++

![Order 1042 goes from the shop's database, to three rows in the warehouse, to a chart of sales by day](visuals/role-journey.json)

A **data engineer** builds what carries data from where it is made to where it is read, and keeps it working. At [Quillby](wiki:data-foundations#the-shop-in-these-lessons), our made-up shop, that means Monday's orders are on a chart on Tuesday morning, and the numbers are right.

## Five stages, from source to chart

![Sources, ingestion, storage, transformation and serving, with the team that owns each at Quillby](visuals/role-stages.json)

Data passes through five stages. At Quillby an app team owns the start, analysts work at the end, and the data engineers own the middle. Other companies draw these lines differently.

- **Sources**: where data is made, such as the shop's database and the courier's files.
- **Ingestion and storage**: bring a copy in and keep it, often in a **warehouse**, a database made for questions.
- **Transformation**: clean and join the copies into tables that people can use.
- **Serving**: hand those tables to dashboards, people and programs.

> **More detail.**
>
> - A source can change without warning, such as a renamed column. The team that owns it may not know that a pipeline reads it.
> - How a copy is brought in, and what can go wrong on the way, is [Pipelines](wiki:pipelines).
> - Why not ask the shop's database directly? See [Transactions vs analytics](wiki:transactions-vs-analytics).
> - Whether the transforming comes before or after the storing is the choice of [ETL vs ELT](wiki:etl-vs-elt).

## A question neither source can answer

![The shop knows when order 1042 was due, the courier when parcel P-31 came, and a joined table says it was 1 day late](visuals/role-prepared.json)

The data is there, but in two places, under two names. A pipeline joins it once, every night, into a table with one row for each order. After that, "which orders were late?" is a short question for anyone.

- **Raw tables** are copies as the source has them, with its own names and ids.
- **A prepared table** has one row for each thing you ask about.
- **The join** is done once, by the pipeline, and not by everyone who asks.

> **More detail.**
>
> - With the prepared table, the count of late parcels is one line: `SELECT COUNT(*) FROM deliveries WHERE came > due;`
> - The pipeline must also decide what to do with an order that has no delivery yet, or a parcel number that matches nothing.
> - The courier picked up parcel P-31 on Wednesday 4 November and delivered it on Friday the 6th, a day after it was due.
> - The shop may later mark the order as delivered, but the day the parcel reached the door is only in the courier's file.

## Who does what

![A data engineer makes the deliveries table, an analytics engineer says what late means, an analyst and a data scientist use it](visuals/role-who.json)

The titles overlap, and in a small company one person does several of these jobs. The difference is mostly in what each one hands over.

- **Data engineer**: the pipelines and the tables, running and on time.
- **Analytics engineer**: clean, tested tables, and one meaning for each number.
- **Analyst**: answers and dashboards for the people who decide.
- **Data scientist**: models that predict, and experiments.

> **More detail.**
>
> - "Analytics engineer" is the newest of these titles. The work is mostly SQL inside the warehouse, often with a tool such as dbt.
> - At Quillby the data engineers share the transformation stage with the analytics engineer.
> - Who does what differs between companies. In an interview, ask what the role you apply for hands over.

## What makes a pipeline good

![A good night and a bad night of one pipeline: the right total, ready on time, unchanged by a rerun, and cheap](visuals/role-good.json)

A pipeline that ran is not yet a good one. Four things are asked of it, and each can be checked. The numbers in the picture are made up.

- **Right**: the warehouse says what the source says.
- **On time**: the tables are ready before someone needs them.
- **Repeatable**: running it again leaves the same result.
- **Affordable**: it costs less than the answers are worth.

> **More detail.**
>
> - A total that agrees does not prove that every row is right. Real pipelines [check more](wiki:data-quality-checks), such as missing values and rows that come twice.
> - A step that can be run again safely is called **idempotent**: see [Idempotency and backfills](wiki:idempotency-and-backfills).
> - In an interview, say which of the four matters most for the case in front of you, and what you would give up for it.
