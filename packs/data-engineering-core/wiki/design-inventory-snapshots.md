+++
title = "Design inventory snapshots"
topics = ["Case studies"]
order = 2
+++

![The pads in Berlin, Lyon, Lisbon and on the road, on four evenings](visuals/stock-pads.json)

How much of each product is in each warehouse, today and on any past day? [Quillby](wiki:data-case-studies#the-shops-in-these-designs) has two warehouses, and a stock room in each of its 400 shops. We treat all of them alike, and call each one a **place**.

## Requirements

![Four questions to answer, and three to leave out](visuals/stock-scope.json)

People ask these questions to plan: buyers, shop managers, finance. A customer at the checkout asks something else, whether this pen can be had right now, and only the stock system itself may answer that.

- **Now**: at most an hour old.
- **The past**: any evening of the last 1,000 days.
- **Why**: each change leads back to a sale, a transfer or a count.

> **More detail.**
>
> - "Any past day" is worth a question: every moment of it, or its end? This page answers with the end of each day, in the place's own time.
> - A table that is an hour old would sell the same last pen twice. The checkout needs a [lock or a reservation](wiki:design-ticket-booking) in the shop's own database.
> - Finance also asks what the stock is worth. Keep what a piece cost, for each product and day, in a table of its own, and multiply.

## Sources and scale

![A snapshot has 2,015,000 rows, a day has 500,000 movements, and 200,000 rows change](visuals/stock-scale.json)

The stock system has a table of movements, and one of what is there now. All numbers here are assumptions, and one of them matters most: nine rows in ten are the same as the evening before.

- **A snapshot**: 5,000 products × 403 places. The last place is the road between the others.
- **1,000 snapshots** are 2.0 billion rows.
- **1,000 days of movements** are 500 million.

> **More detail.**
>
> - The movements of a day: 300,000 lines sold in shops, 100,000 sold on the web, and 25,000 transfer lines (one product on one transfer), at four movements each. Deliveries from makers and returns are few beside these.
> - A row of the snapshot has 4 columns, for the evening, the product, the place and the pieces: 2.0 billion × 4 × 8 bytes = 64 GB before compression.
> - In the lessons, stock was two warehouses and [10,000 rows an evening](wiki:fact-tables#events-leave-gaps-snapshots-dont). The shops make it 200 times as much.

## Data model

### Two tables

![Three movements of pads on Thursday, and the two evenings on either side of them](visuals/stock-tables.json)

`stock_moves` says what happened, `stock_evenings` what was left. They are a [transaction table and a periodic snapshot](wiki:fact-tables) of the same thing, and each can be checked against the other.

- **One row of `stock_moves`**: one product, in or out of one place, at one moment.
- **One row of `stock_evenings`**: one product in one place at the end of one day.
- **The same products and days** as in [shop sales](wiki:design-retail-sales), so sales and stock can stand side by side.

> **More detail.**
>
> - A movement keeps the number of what caused it: a receipt, an order, a transfer, a count. That is how a change is explained later.
> - Pieces in are positive and pieces out negative, so that a plain `SUM` works. The kind of movement is a dimension.
> - Products and dates are [conformed](wiki:conformed-dimensions): the same rows as for the sales.
> - The day of a movement is the day in its place. Lisbon's clock is an hour behind Berlin's, and each has its own midnight. The web shop ships from Berlin and Lyon, so its day is [Berlin's day](wiki:transforming-data#one-order-two-days), as in the lessons.

### A place for what is on the way

![60 pads leave Berlin on Wednesday and reach Lisbon on Saturday, and the road holds them in between](visuals/stock-road.json)

A transfer takes days. If it left Berlin and simply appeared in Lisbon later, Quillby's total would drop and rise again for no reason. So the road is a place too, and nothing is ever nowhere.

> **More detail.**
>
> - "What is on its way to Lisbon?" is the sum of the movements on and off the road, for the transfers to Lisbon. One that arrived in full adds up to zero.
> - If 58 of the 60 arrive, 2 stay on the road. A transfer that is still there after two weeks is a loss that somebody should look into.

## Pipeline design

![Wednesday evening's stock plus Thursday's movements gives Thursday evening's, with a row for every product](visuals/stock-night.json)

New movements come in every hour. Once a night, the last evening plus the day's movements makes the next evening. Every product in every place gets a row, moved or not.

- **Built, not changed**: an evening is written as a whole, so [a second run](wiki:idempotency-and-backfills) gives the same rows.
- **In order**: Thursday needs a finished Wednesday.
- **Now** is the last evening plus what has moved since. Sunday's 43 pads less 6 sold on Monday are 37.

> **More detail.**
>
> - Movements are only ever added, so read them [by what is new](wiki:incremental-extraction), with an overlap, and drop those you have by their id.
> - The first evening needs a start: a copy of the stock system's own table, taken once.
> - One bad evening makes all later ones wrong. That is the price of building on yesterday, and why the checks come next.

## Quality and operations

![Of 2,015,000 expected rows 5,000 are missing, which is one place](visuals/stock-check.json)

You know how many rows a snapshot must have, which is rare for a table. Test that first: a place that is missing looks like a place with nothing in it.

- **No stock below zero.** Where there is, a delivery was often not booked yet.
- **Transfers add up to zero** over all places.
- **Against the source**: once a night, compare "now" with the stock system's own table.

> **More detail.**
>
> - When a check fails, [stop](wiki:data-quality-checks#does-the-load-stop) before the next evening is built, and keep showing the last good one with its date.
> - The expected number changes when a shop opens or a product is added. Take it from the lists of that day, and don't write it down as a constant.
> - Zeros make the table larger, and they make it testable. Without them, "none left" and "not loaded" look the same.

## Deep dives

### Movements, snapshots or both?

![All stock now takes 500 million rows from the movements alone, and 2.5 million with last evening's snapshot](visuals/stock-both.json)

Both, as each is bad at what the other does well. Movements explain a change but have to be added up from the first day. A snapshot is one quick look, and has no idea why.

- **"How many on 12 November?"** The snapshot.
- **"Where did they go?"** The movements.
- **"How many now?"** The last snapshot, and the movements since.

> **More detail.**
>
> - For one product in one place it is about 250 movements, and either way is quick. The snapshot pays off for questions about many products at once.
> - If you may keep only one, keep the movements, with the first count. Snapshots can be made from them, and not the other way round.
> - A third kind of table has one row that is [filled in](wiki:fact-tables#a-row-that-is-filled-in) stage by stage. It fits an order or a transfer better than a shelf: a transfer has a number, a pad has none.

### Stock can't be added up over days

![Seven evenings of pads in Lisbon, four questions with a right answer, and a sum that means nothing](visuals/stock-week.json)

Adding up places is fine, and adding up days is not. Ask what the reader wants to know about the week: the end of it, the average, the worst evening, or how often there was none.

- **For an average over several places**, add up each evening first, then divide by the evenings.
- **Zeros count.** Leave them out, and the average is about 31, and not 22.

> **More detail.**
>
> - 154 / 5 = 30.8 is what you get when the two empty evenings have no row.
> - A plain `AVG` divides by the rows. Over three places it gives the average of one place, and not of the three together.
> - People will write `SUM` anyway. A shared definition can help: dbt's semantic layer lets you name the dimension over which a number must not be added up (`non_additive_dimension`).

### Billions of rows that hardly change

![Gold ink takes seven rows for seven evenings, or two rows for the two numbers it had](visuals/stock-ranges.json)

Write a row only when the number changes, with the first and the last evening on which it was true. A past evening is then the row whose range it lies in.

![2.0 billion rows for every evening, 0.4 billion with ranges for old ones, 0.2 billion with ranges only](visuals/stock-sizes.json)

Ranges are smaller, and harder to repair: a late movement can cut one in two, and changes every range after it. So keep the last 100 days as evenings, which are easy to build again, and fold older ones into ranges.

> **More detail.**
>
> - The stock on 11 November: `WHERE from_day <= '2026-11-11' AND to_day >= '2026-11-11'`. Put both tables behind one view, so that nobody has to know where the border is.
> - A range is a [version with two dates](wiki:slowly-changing-dimensions#type-2-add-a-row-for-each-version). Here the second one is its last day, and there the first day after it. Say which one you mean.
> - Ask first whether 64 GB is a problem at all. A [column store](wiki:row-vs-column-storage#equal-values-shrink) shrinks equal values that lie next to each other, so sorting by place and product, then by day, gives much of the same gain. One evening is then spread over the whole table.
> - Another way is to keep only the last evening of each month. It is simple, but "any past day" is then no longer true.

### Who is right when they disagree?

![A late movement is added and its day built again, and three lost bottles become a movement of their own](visuals/stock-differ.json)

The movements win over the snapshot, because it was made from them. The shelf wins over both. So book the difference as a movement, in the stock system: change only your own tables, and the two never agree.

- **A late movement** belongs to the day on which it happened.
- **A count** belongs to the day of the counting, as nobody knows when the bottles went.

> **More detail.**
>
> - Build the later evenings again too, as each stands on the one before. A shortcut is to add the late −20 to each of them, but it is one more piece of code to get right.
> - Watch the counts by place. One that always loses a little has a problem that no pipeline can fix.
> - Once finance has closed a month, leave its evenings alone, and book the late movement in the open month.

### The whole design

![The final design: movements every hour, evenings every night, and ranges for what is older than 100 days](visuals/stock-design.json)

One table says what happened, and the others are quicker ways to read it.

> **More detail.**
>
> - **What to say in order**: movements and evenings, a row for every product even at zero, never a sum over days, ranges for the old years, a count as a movement.
> - **Expect a follow-up on speed**: for stock that is seconds old, read the movements as a [stream](wiki:logs-and-kafka), and keep the current number by product and place.
> - **Expect a follow-up on growth**: ten times the shops are ten times the rows, and each place can be built by itself, side by side with the others.
