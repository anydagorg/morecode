+++
title = "Design a real-time dashboard"
topics = ["Case studies"]
order = 6
+++

![The dashboard at 20:41:12: 3,000 orders and €75,000 in the last hour, 8 orders so far this minute, and Tuesday's €1,075,000 from the books](visuals/live-screen.json)

Operations wants the orders and revenue of the last hour, a few seconds old, and equal to the books the next day. The shop is [Quillby's](wiki:data-case-studies#the-shops-in-these-designs), on the web. These two wishes pull apart, and the design has to keep both.

## Requirements

![Four questions to answer, and three to leave out](visuals/live-scope.json)

Ask first what someone will do with a number that is seconds old. Here they call the payment company when orders stop. Then say in one sentence what revenue is, because two numbers can only agree if they count the same thing.

- **Fresh**: a new order is on the screen within 10 seconds.
- **Revenue**: the goods of all orders placed in that time and not cancelled.
- **Equal**: from the next morning, a past day is what the books say.

> **More detail.**
>
> - Delivery is [not revenue](wiki:transforming-data#cleaning-is-not-modeling) at Quillby. A return doesn't change this number, on the screen or in the books. It is counted apart, on the day it comes back.
> - A cancelled order leaves the minute in which it was placed. Another shop may take it off when it is cancelled. Both are fine, if the books do the same.
> - A day begins at midnight in Berlin.

## Sources and scale

![In a busy hour 300 screens ask 216,000 times, 3,000 orders are placed, and the answer needs 600 rows](visuals/live-scale.json)

The source is there already: the topic `shop.public.orders` of the [orders pipeline](wiki:design-orders-pipeline), with every change of every order. That pipeline takes 10 minutes to reach the warehouse, so the dashboard reads the topic itself.

- **Few orders**: a busy hour is assumed to have 3,000, or 50 a minute.
- **Many readers**: 300 screens, each asking every 5 seconds.

> **More detail.**
>
> - 300 screens ÷ 5 seconds = 60 questions a second.
> - A normal day has 120,000 changes, 1.4 a second. One small machine could count them. The second one is there for when the first fails.
> - An order is €25 of goods on average, so 3,000 are €75,000.

## Data model

![A stream job reads the topic, remembers the orders and writes a row for each minute, while the nightly run writes a row for each day](visuals/live-tables.json)

Store a number for each **minute**, and let every question add up the minutes it needs. The last hour is 60 of them. The books have a table of their own, so a live number never overwrites one of theirs.

- **`live_minutes`**: one row is one minute and one country, with its orders, its revenue and whether it is complete.
- **Known orders**: what the job remembers of each order of the last three days.
- **`daily_revenue`**: one row is one day, from the [nightly run](wiki:transforming-data#rebuild-only-the-days-that-changed).

> **More detail.**
>
> - 1,440 minutes × 10 countries = 14,400 rows a day, or 43,200 for three days.
> - The job remembers the country, the minute, the last value and whether it is cancelled. At an assumed 100 bytes, three busy days of 44,000 orders are 13 MB.
> - Store the minute in UTC. The night when the clocks go back has the hour from 2 to 3 twice.
> - A screen that shows the last hour takes the last 60 minutes that are over, and shows the current one beside them.

## Pipeline design

![Order 9201 passes the reader, the topic, the stream job and the API, and is on the screen after 10 seconds at most](visuals/live-way.json)

Ten seconds are a budget, so give each part its share. The job writes **totals**, such as "Germany has 13", and never "add 1". A total that is [written twice](wiki:delivery-guarantees#a-second-time-without-harm) does no harm.

- **Orders are counted by when they were placed**, and not by when they arrive.
- **What it remembers and its place** in the log are [saved together](wiki:state-and-stream-joins#a-checkpoint-lets-it-carry-on), so after a crash it goes on from there.
- **An order older than three days** is left to the books.

> **More detail.**
>
> - A write is an upsert: `INSERT … ON CONFLICT (minute, country) DO UPDATE`. In Flink's SQL, the JDBC sink works this way if the table has a primary key. It can write twice, and the end is right.
> - After a crash the job writes some older totals again. For a few seconds a minute can go back from 13 to 12.
> - The topic's key is the order's number, so the changes of one order come in order. The job then passes the difference on by minute and country.
> - Without a saved place, the job can start at the oldest event. The log keeps 7 days, more than the three that it needs.

## Quality and operations

![In a quiet night the last order is 6 minutes old and the test change 4 seconds. When the job has stopped, both are 6 minutes old](visuals/live-check.json)

A dashboard that has stopped looks like a calm one: the last number stays there, large and wrong. So the screen has to show its own age. The newest order is no measure for it, since at night there may be none for minutes.

- **A test change** every 5 seconds goes through the same reader and the same job.
- **Over 30 seconds**, the screen turns grey and says since when.
- **Wake someone** only if it lasts, say for 5 minutes.

> **More detail.**
>
> - This is the [heartbeat](wiki:design-orders-pipeline#quality-and-operations) of the orders pipeline: a small table in the shop's database that Debezium changes at an interval you set. The job notes its time beside `live_minutes`.
> - It has a topic of its own, so it proves that the reader and the job are alive. For the orders themselves, watch the [lag](wiki:logs-and-kafka#lag-how-far-behind-a-reader-is) of each partition as well.
> - While the stream is down, orders are safe in the shop and in the log. The job catches up and the minutes come right.
> - An alarm for "no orders" compares with the usual number at that hour. At 03:00, six minutes without one can be normal.

## Deep dives

### How fresh, and at what price?

![Once a night takes 2 machine hours a day, a load every 5 minutes 4.8, and a stream 48](visuals/live-cost.json)

Each step towards "now" costs more. From a day to 10 minutes it is little. From 10 minutes to 10 seconds it is ten times the machine hours, and someone who gets up when it stops. Ask whether 10 minutes would do.

- **What will you do** in those 10 minutes? If nothing, take the cheaper way.
- **Try the simplest first**: a query on a [read copy](wiki:transactions-vs-analytics) of the shop, every few seconds.

> **More detail.**
>
> - With 3,000 orders an hour and an index on the time, that query is quick. The stream pays off when there are far more events, several sources, or sums that a query can't redo each time.
> - The nightly 2 hours are 10 machines for the 12 minutes until `daily_revenue` is ready. The €0.30 an hour are assumed: at that price, 10 machines for 40 minutes cost €2 a night, which is the €60 a month on the bill in [Cost](wiki:data-platform-cost).
> - The database and the API are not in these figures.
> - Going to 1 second costs again: the screens would ask five times as often, or need a connection on which the server sends each change.

### Windows that are still open

![The minute 20:41 is filling, 20:40 waits for an order that was saved late, and then it is complete](visuals/live-open.json)

A minute that is over can still get an order. So show it at once, and say **"so far"** until the [watermark](wiki:event-time-and-windows#when-is-a-window-finished) has passed its end. Without those words, the last bar of every chart looks like a fall in sales.

![Order 9204 is placed for €60, becomes €45 and is cancelled, and each time the minute 20:12 is corrected](visuals/live-cancel.json)

"Complete" means that no new order is expected. It can still change, as orders are changed or cancelled for days. The job corrects the minute, and for that it has to know what it counted before.

> **More detail.**
>
> - An order gets its time when it is made and enters the log when it is saved. So one of 20:40:58 can come after one of 20:41:05.
> - A plain window gives its result when the watermark passes its end. This job keeps a running total for each minute instead, writes it whenever it changes, and marks it as complete later.
> - The watermark is the time of the newest order less 10 seconds. An order that comes even later is still counted here, as the row can be written again.
> - At night the next order may take minutes, so "so far" stays longer. In Flink, a partition without orders holds the watermark back, unless you let it be left out (`withIdleness`).
> - By default PostgreSQL's log doesn't have the old values of a changed row, and the orders pipeline keeps it so. So the job remembers them, and reads the events as plain JSON: Flink's own format for them, `debezium-json`, asks for `REPLICA IDENTITY FULL` with PostgreSQL, and then the log grows.

### One answer for many screens

![Each screen with its own connection makes 300, while an API with a stored answer asks the database 5.5 times a second](visuals/live-many.json)

All screens want the same few answers. So the API asks once, keeps the answer for 2 seconds and gives it to everyone. A hundred more screens then cost the database nothing.

- **PostgreSQL is enough**: 43,200 small rows, changed by key.
- **When not?** With clicks by page, product and device, take a store made for sums over many rows, such as ClickHouse or Pinot.

> **More detail.**
>
> - PostgreSQL has a limit of 100 connections by default (`max_connections`), and each takes memory. The API needs a handful.
> - 11 answers: one for all countries, and one for each of the ten. A free choice of dates and filters would make far more, and the stored answer would help less.
> - Keep the answer for a time that is in the budget. Here the 2 seconds are part of the 10.
> - The price of ClickHouse is the correction. In a `ReplacingMergeTree` table it is a new row, and the old one is dropped some time later, so a query has to ask for the newest (`FINAL`).

### Live numbers against the nightly ones

![Live and books differ by 117 orders at first, by 3 when compared at the same moment, and those 3 are found in one hour](visuals/live-differ.json)

Two programs that count the same day will differ one morning. Compare them **at one moment** first, as most of a gap is often time. What is left is a fault: a rule that only one of them has, or orders that one of them missed.

![Wednesday is live until the nightly run is done on Thursday at 02:40, and comes from the books from then on](visuals/live-switch.json)

The books win, and nobody copies numbers by hand: for a past day, the API reads the books. When they change, the screen does too. Until the run is done, the day says **"provisional"**.

> **More detail.**
>
> - For a comparison at 02:00, the run keeps a copy of Wednesday's live rows from then, and takes each order [as it was at 02:00](wiki:design-orders-pipeline#the-current-table-and-the-history). A change within seconds of it can be on one side only, so look for what is still missing a night later.
> - Compare the orders as well as the euros. Two faults can cancel out in one of them.
> - A usual cause is the day itself: one program cuts it in UTC and the other in Berlin. In winter that moves an hour of orders.
> - This is the [price of two paths](wiki:lambda-vs-kappa#the-price-the-logic-twice). Keep the rule for revenue in one place that both read, if your tools allow it.
> - If the run is late, Wednesday stays live and provisional. Delete a day's live rows only once the books have it: three days are the usual case and not a limit.

### The whole design

![The final design: a stream job makes today's minutes from the topic, the nightly run makes the books, and an API reads both](visuals/live-design.json)

The stream says how it is going, and the books say how it went.

> **More detail.**
>
> - **What to say in order**: what they do with it, the budget of 10 seconds, minutes as rows, totals and not additions, "so far", one answer for all, and the books for every past day.
> - **Expect a follow-up on more shops**: the [400 shops](wiki:data-case-studies#the-shops-in-these-designs) have 100,000 receipts a day. The tills would have to send each one as it is printed, and a shop's day ends at its own midnight, not at Berlin's.
> - **Expect a follow-up on different buyers in the last hour**: they can't be added up over minutes. Keep a [sketch](wiki:design-clickstream#a-funnel-over-billions-of-rows) in each row, and merge those of the last 60 minutes. A sketch can't forget the buyer of a cancelled order.
> - **Expect a follow-up on Kappa**: the stream could make the books too. Then [a replay](wiki:lambda-vs-kappa#kappa-one-path-and-replay) has to reach as far back as the books do.
