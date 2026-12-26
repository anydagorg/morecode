+++
title = "Fact tables"
topics = ["Data modeling"]
order = 2
+++

![Order 1042 in a transaction table, in a periodic snapshot of the stock and in an accumulating snapshot](visuals/fact-kinds.json)

A fact table keeps what a process measured. There are three kinds, and they differ in what makes a new row: something happened, time passed, or something began.

- **Transaction**: one row for each event. A sale, a click, a payment.
- **Periodic snapshot**: one row for each thing at each point in time. The stock every evening.
- **Accumulating snapshot**: one row for each thing on its way, updated as it moves.

> **More detail.**
>
> - One process often needs two kinds. Sales say what went out, and the snapshot says what is left.
> - The usual columns are keys to the dimensions, an order number or something like it, and the numbers.
> - If you are not sure which kind to begin with, take the transactions. They hold the most detail.

## Events leave gaps, snapshots don't

![Gold ink over five days has two rows in the sales table and five in the stock table](visuals/fact-dense.json)

No sale means no row in `sales`. A snapshot has a row every evening for each product it tracks, even with none left, so a missing row there is a mistake and not a quiet day.

- **"How many were sold?"** Add up the events.
- **"How many did we have on Wednesday?"** Read one row of the snapshot.
- **The price** of a snapshot is its size: it grows every evening, whatever happens.

> **More detail.**
>
> - 5,000 products × 2 warehouses = 10,000 rows an evening, or 10 million in 1,000 days.
> - You could work the stock out from every delivery and sale since the first day. It is slow, and one missing event makes every later number wrong.
> - To save space, some teams keep only the last evening of each month for old years. [Design inventory snapshots](wiki:design-inventory-snapshots) weighs this for 403 places.
> - A snapshot can also add up a period, such as each product's sales in a month.

## A row that is filled in

![The row of order 1042 gets its dates one by one: placed, packed, sent, delivered](visuals/fact-progress.json)

An accumulating snapshot suits work with a beginning, an end and known stages. All the dates are in one row, so "how long does it take?" is one subtraction.

- **One row for each order**, added when the order is placed.
- **One date for each stage**, "not yet" until it is reached.
- **Rows change**, so the load has to [update as well as add](wiki:loading-data).

> **More detail.**
>
> - Average the days between two dates to see which stage is slow. Count the orders with "packed" and without "sent" to see what is waiting now.
> - Each date is a key to the [date dimension](wiki:dimension-tables#one-table-in-several-roles), and "not yet" is a row of its own there.
> - The row shows where an order is now, and not how it got there. An order packed twice still has one packing date. If that matters, keep the events too.
> - Some things have no last stage, such as what Quillby owes a supplier. Keep those in a periodic snapshot.

## What may be added up

![The stock of two warehouses adds up on one evening, but not over three evenings](visuals/fact-additive.json)

Before you write `SUM`, ask in which direction. Stock adds up across warehouses and not across days, because the same pen is counted again every evening.

- **Additive**: adds up in every direction. Quantity sold, revenue, cost.
- **Semi-additive**: in some directions, mostly not over time. Stock, an account's balance.
- **Non-additive**: in none. A price, a percentage, a temperature.

> **More detail.**
>
> - Be careful with `AVG` too. Kept as six rows, one for each evening and warehouse, the stock in the picture averages 39: that is one warehouse on one evening. For all the stock, first add up each evening, then average the evenings: 78.
> - Revenue is additive in one currency only. Convert it when you load it, or keep the currency beside it and never add across.
> - Counts of different people don't add up either. A customer who buys on Monday and on Tuesday is one customer, not two.
> - An account's balance for every evening is the subject of [Design bank account balances](wiki:design-bank-balances).

## Store the parts of a ratio

![The average of two margins is 35 percent, while the margin of both sales together is 15 percent](visuals/fact-ratio.json)

A percentage in a fact table can't be added up or averaged fairly. Store the two numbers it is made of, add those up, and divide at the end.

- **Margin**: store revenue and cost.
- **Unit price**: store revenue and quantity.
- **Conversion rate**: store the visits and the orders.

> **More detail.**
>
> - The nib brought in €10 and cost €4, a margin of 60%. The gold pen brought in €90 and cost €81, a margin of 10%.
> - In short: add first, divide last.
> - A difference of two additive numbers is safe to store. Profit, which is revenue minus cost, adds up in every direction.

## A fact with no number

![A table of visits to a class, and a table of what was for sale, neither with a number to add up](visuals/fact-none.json)

Sometimes the row itself is the fact. A **factless fact table** has only keys, and you count its rows.

- **Something happened**: a customer came to one of Quillby's free drawing classes.
- **Something was possible**: a product could be bought that day.
- **What did not sell**: take all that was for sale that day, and leave out what is in `sales` for it.

> **More detail.**
>
> - `sales` can't answer that last question alone. A product that sold nothing has no row there.
> - Logins, page views and "this nurse was on duty" are other examples.
> - Some teams add a column that is always 1, so that a tool can use `SUM`. It says nothing that a count of the rows doesn't.
