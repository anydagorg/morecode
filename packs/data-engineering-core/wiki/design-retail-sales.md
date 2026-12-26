+++
title = "Design a retail sales warehouse"
topics = ["Case studies"]
order = 1
+++

![Receipt 417 has a shop and a day for all of it, and a product and an offer for each line](visuals/retail-receipt.json)

A chain of shops wants its sales by product, shop, day and promotion. The chain is [Quillby's](wiki:data-case-studies#the-shops-in-these-designs), with 400 shops. What it has to work with is what its tills record: receipts.

## Requirements

![Four questions to answer, and three to leave out](visuals/retail-scope.json)

Ask which questions the tables are for before you draw one. Then ask how fresh, how exact and how far back. Each of those changes the design.

- **Fresh**: yesterday's sales, by 07:00.
- **Exact**: the same total as the tills, to the cent.
- **Quick**: a chart opens in a few seconds.
- **History**: 1,000 days, so that a week can be compared with the same week last year.

> **More detail.**
>
> - "Who bought it?" needs a loyalty card or a login. Most receipts in a shop have neither, so it is another project.
> - Say early what "sales" means. Here it is what the customer paid, after the offer and without delivery. A return is a line with a negative number of pieces, on the day it comes back. The web shop [counts its returns apart](wiki:design-realtime-dashboard#requirements), so leave these lines out when the two stand side by side.
> - If the shops need numbers during the day, the nightly file isn't enough. Then each till sends its receipts as they are printed.

## Sources and scale

![Tills, products, shops and the offer plan, and a normal day of 100,000 receipts and 300,000 lines](visuals/retail-scale.json)

The tills send lines, and the lists give them words. Only the tills send much, and 24 GB for 1,000 days is little for a warehouse. The hard part is to have every line, once.

- **A till's file** has codes: shop `118`, product `2004`, offer `3F2`.
- **The offer plan** is made by marketing. No till knows it all.
- **800 senders** means that on some nights one of them is silent.

> **More detail.**
>
> - 400 shops × 250 receipts × 3 lines = 300,000 lines a day. At €5 a line, that is €1.5M, beside the €1M of the web shop.
> - 300 million lines × 10 columns × 8 bytes = 24 GB before compression. See [Row vs column storage](wiki:row-vs-column-storage).
> - Real days are not even. A Saturday in December may be several times a Tuesday in February, so plan the night for the largest day.

## Data model

### A star around the line

![A row of shop_sales with four keys, a receipt number, a line number and four numbers to add up](visuals/retail-star.json)

One row is **one line of one receipt**. The four words of the question become four dimensions, and what is left are numbers. The first deep dive compares this grain with others.

- **Every line has a promotion**: "none" is a row of that table too.
- **The receipt number stays in the row**, as it needs [no table of its own](wiki:dimension-tables#a-number-with-no-table).
- **Revenue is after the discount**, and the discount is beside it.

> **More detail.**
>
> - Our tills number receipts from 1 to 9999, then start again. So a line is found by its day, shop, receipt (`2-417`: till 2, number 417) and line number together.
> - The price paid for one piece is not stored. It is revenue divided by quantity, and can't be [added up](wiki:fact-tables#what-may-be-added-up).
> - Our tills give a line one offer at most. If a line could have two, give the pair a row of its own among the promotions, as with [small flags](wiki:dimension-tables#small-flags-share-one-table).

### Shops and web together

![Joining 3 shop rows to 2 web rows gives €117, while adding up each table first gives the right €45](visuals/retail-both.json)

The web shop has its own fact table, `sales`. The two share their dates, products and promotions, so "ink" means the same in both. Never join them row by row: add up each one, then put the results side by side.

> **More detail.**
>
> - They stay two tables because their rows differ. A web order has a customer and a delivery, a receipt has a till.
> - Use a full outer join for that, or a product that sold on one side only drops out.
> - A view that puts the rows of both under each other (`UNION ALL`), with only the columns they share, is right as well.
> - Dimensions that several fact tables share are called [**conformed**](wiki:conformed-dimensions).

## Pipeline design

![In one night the tills' files are kept, their codes become keys, and Thursday is written as one piece](visuals/retail-night.json)

Everything works on **one day at a time**. Loading a day replaces all of it, so a run that failed halfway, or [ran twice](wiki:idempotency-and-backfills), does no harm. The files stay as they came, and any day can be built from them again.

- **Raw first**: keep one file for each till and day, so a bug is fixed from the files and a file sent twice counts once.
- **Codes to keys**: an unknown code gets the ["unknown" row](wiki:dimension-tables#a-row-for-unknown), and a line is never dropped.
- **Lists before lines**, or today's new product isn't known yet.

> **More detail.**
>
> - Store `shop_sales` in one [partition](wiki:file-layout-and-tuning#a-folder-for-each-day) for each day. BigQuery can overwrite a single partition, and Delta Lake does it with `replaceWhere`. Readers see the old day or the new one, and nothing in between.
> - Let the day of the partition come from the receipt, and keep the time of loading in a column of its own.
> - Deleting the day and then inserting it, each in a transaction of its own, would leave the day empty if the run stops in between. See [Staging, then swap](wiki:loading-data#staging-then-swap).

## Quality and operations

![Two tills agree with what was loaded, one is €15 short, and one has sent no file](visuals/retail-check.json)

The tills count for themselves, so use that. Compare each till's own total with what was loaded, before the reports open. One total for the whole chain could hide two gaps that cancel out, and never says which till it was.

- **A gap**: hold back that till's day, count it as missing on the report, and look at the file.
- **No file**: open the reports, and write "799 of 800 tills" on them.
- **Unknown codes**: count them, and warn when there are more than usual.

> **More detail.**
>
> - To notice that a file is missing, you need a list of what should have come: every open till, every day. Shops close for holidays and get new tills, so somebody has to own that list.
> - These are the [checks](wiki:data-quality-checks#check-before-you-publish) before the reports open. How old the newest day is needs [a monitor](wiki:monitoring-and-freshness) that stands outside the run.
> - Compare the number of receipts as well as the money. Two mistakes can cancel out in one of them.
> - Tell the reader in the report itself. A number that will still change should look like one.

## Deep dives

### Which grain?

![A receipt has no product, a daily total has no receipts, and only the line has all of them](visuals/retail-grain.json)

Take the line. It has the most rows, but a row for each product, shop and day would save less than half of them.

- **By receipt** loses the product and the offer, half of the question.
- **By product, shop and day** loses which things were bought together.
- **By line** can be added up to both of the others.

> **More detail.**
>
> - "What do people buy with ink?" needs lines and receipt numbers. Nobody asked for it, but somebody will.
> - With no offer in the row for a day, an offer that starts at noon leaves one row with two prices in it, and no one offer to give it.
> - 180,000 rows come from an assumption: a shop sells 450 of its 5,000 products on a normal day.

### Which offers sold nothing?

![Four inks were on offer, two sold, and of the other two one had run out](visuals/retail-unsold.json)

A sale that didn't happen has no row. So keep a second table, `offers`: what was on offer, in which shop, from which day to which. Take away what sold, and the rest is the answer.

- **It has no number to add up**, only keys and dates: a [factless table](wiki:fact-tables#a-fact-with-no-number).
- **It comes from the offer plan**, and not from the tills.
- **The stock** tells "nobody wanted it" from "there was none".

> **More detail.**
>
> - Ink week has 250 inks in 400 shops: 100,000 rows, with a first and a last day. A row for each day would make 700,000 of the same.
> - "Did the offer work?" is a harder question. More ink sold in Ink week, but would some of it have sold the week after? Compare with the same weeks a year before, or next time leave a few shops out of the offer.
> - [Design inventory snapshots](wiki:design-inventory-snapshots) builds the stock table.

### What if a till sends its day late?

![Ghent's file for Thursday arrives on Saturday, and Thursday is built again from all 800 files](visuals/retail-late.json)

The date on the receipt, in the shop's own time, decides the day, not the arrival. A late file goes to the raw files of its own day, and that day is built again. No special code is needed, because it is the same job as every night.

- **Which days?** [Those that changed](wiki:transforming-data#rebuild-only-the-days-that-changed): they got a new file since the last run.
- **Say it**: a number that people saw on Friday is different on Sunday.

> **More detail.**
>
> - Adding only the late lines looks cheaper. Appended, a file sent twice counts twice. A [merge](wiki:loading-data) on day, shop, receipt and line would not, but it leaves in a line that a corrected file no longer has.
> - Set a limit with finance, such as the tenth of the next month. After it a month is closed, and a late file is shown as a correction in the month that is still open.
> - A late line takes the keys that [held on its day](wiki:late-arriving-data#a-late-sale-takes-the-old-version), as when a product has moved since.
> - The till's clock can be wrong. A receipt from next year is a fault to look at, and not a sale of next year.
> - This is late data in batches. [Event time and windows](wiki:event-time-and-windows) has the same problem in a stream.

### How do the summaries stay equal to the detail?

![A summary by category, shop and day has 8,000 rows at most, against 300,000 lines](visuals/retail-sizes.json)

First make few of them. A summary is worth having when it leaves out most of the rows, so by category or by product, but not by product and shop.

![Ghent's late file changes the lines of Thursday, and the summary is €1,875 short until it is built again](visuals/retail-equal.json)

Then never write to one directly. Each is made from the lines, for a whole day, by the job that loaded that day.

> **More detail.**
>
> - Some warehouses keep a summary up to date by themselves, as a **materialized view**. BigQuery can answer from one even if the query names the big table. In Snowflake such a view reads a single table, so it can't join the category in.
> - Don't add up the number of receipts over categories. Receipt 417 has a pen, an ink and a pad, so it is in three of them.
> - When a product moves to another category, a stored summary keeps the old one for old days until you build it again, while the joined lines show the new one. Decide which you want.

### The whole design

![The final design: raw files, a pipeline that builds one day at a time, a star, and summaries made from it](visuals/retail-design.json)

One table of lines answers the questions. With the raw files kept, it and the summaries can be thrown away and built again.

> **More detail.**
>
> - **What to say in order**: the questions, the line as the grain, a day as the unit of loading, the tills' totals as the check, and few summaries.
> - **Expect a follow-up on changes**: a shop moves to another region, and last year's report should still show the old one. Give the shop [a row for each version](wiki:slowly-changing-dimensions#type-2-add-a-row-for-each-version).
> - **Expect a follow-up on today**: have the tills send each receipt as it is printed, for a first number, and let the night's files correct it.
> - **If the night gets too long**, load shops side by side. No shop's lines depend on another's.
