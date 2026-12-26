+++
title = "Design an ad click counter"
topics = ["Case studies"]
order = 17
+++

![Five clicks on one ad become two counts of two, because one click was sent twice](visuals/click-minute.json)

An ad click counter sends people to the advertiser's site and counts them. The advertiser pays for each click, so the count has to be quick now and right in the end.

## Functional requirements

![Three features the system must have, one to offer and three to leave out](visuals/click-scope.json)

Two features make the product: open an ad, and chart its clicks. In our example, a click costs the advertiser €0.50.

- **The smallest step** of the chart is one minute.
- **One showing, one click**: tapping the same ad twice counts once.
- **Billing** by these counts decides how exact they have to be.

> **More detail.**
>
> - Good questions to ask: how fresh must the chart be? How far back does it go? Who corrects a wrong count?
> - This page answers: 15 seconds, one year by the minute and longer by the day, and we do, every night.

## Non-functional requirements

![3,000 clicks a second, 15,000 at the peak, and at most 333 new counts](visuals/click-load.json)

Clicks never stop, and charts are opened now and then. So this design is about writing without losing anything.

- **Right in the end**: by morning, each click of yesterday counts once.
- **Quick redirect**: saving the click adds 50 ms at most.
- **Fresh**: a click is in the chart within 15 seconds.
- **Quick charts**: under a second, for a day and for a year.

> **More detail.**
>
> - 3,000 clicks a second are about 260 million a day. At 200 bytes each, that is 52 GB a day and 19 TB a year. See [estimation](wiki:back-of-the-envelope).
> - A minute without a click has no row. So 20,000 ads give at most 28.8 million counts a day, 9 times fewer than clicks.
> - An average ad gets 12,960 clicks a day, or 9 a minute.

## Core entities

A click never changes. A count is worked out from clicks, so it can always be made again.

- **Ad**: whose it is, the address it leads to, and the price of a click.
- **View**: one showing of an ad to one person, with its own id.
- **Click**: the view, the ad and the time.
- **Count**: an ad, a minute and a number.

## API design

![GET /go/81 redirects to the bike shop, and GET /v1/clicks returns a count for each day](visuals/click-api.json)

The link in the ad carries the id of the view, so we can spot a repeat.

- **`GET /go/{view}`** saves the click and answers with a redirect.
- **`GET /v1/clicks`** takes an ad, two dates and a step, such as a day.

> **More detail.**
>
> ```text
> GET /go/81.bike-sale.k3Zq
>   302, Location: https://pedal.example/sale
>
> GET /v1/clicks?ad=bike-sale&from=2027-03-04&to=2027-03-05&step=hour
>   200 { "counts": [["00:00", 212], ["01:00", 140], ...],
>         "corrected_until": "2027-03-04" }
> ```
>
> - `corrected_until` is the last day that the nightly recount has checked.
> - Sign the view id when the ad is shown (`k3Zq`), or anyone could invent views and run up the bill.
> - Look the shop's address up from the ad. Unsigned in the link, it would let people use our name to send others anywhere.

## High-level design

### Take the click

![The click goes into a log on three machines before Ines is sent to the shop](visuals/click-take.json)

Save first, redirect second. The log, such as Kafka or Kinesis, is a list that only grows, so saving takes a few milliseconds.

- **The redirect is a [`302`](wiki:design-url-shortener#301-or-302)**, so every click passes through us.
- **No answer in 50 ms**: redirect anyway, keep the click on disk, send it later.
- **The cost**: if that disk dies too, those clicks are lost.

> **More detail.**
>
> - In Kafka, `acks=all` waits for every copy that is up to date. Ask for at least two with `min.insync.replicas`.
> - Kinesis keeps copies in three availability zones, which are separate data centres.

### Count by the minute

![Counting when asked is slow, adding 1 at each click makes a queue, and counting from a log does neither](visuals/click-ways.json)

A counter reads the log, keeps one number for each ad and minute, and writes them to a table every 10 seconds. Charts read the table.

- **A burst waits** in the log. The chart falls behind, and no click is lost.
- **The log keeps 7 days**, so after a bug you fix the counter and read again.

> **More detail.**
>
> - The log is cut into 30 parts (partitions in Kafka, shards in Kinesis), and 10 counters read three each. An ad's clicks all go to one part, so one counter has its whole count.
> - At the peak, that is 500 clicks a second for each part. Kinesis takes 1,000. Kafka has no fixed number, so measure.
> - Kafka keeps 7 days by default. Kinesis keeps one unless you ask for more.
> - Flink is a ready-made counter of this kind. Explain what it does for you before you name it.

## Deep dives

### What if a click is sent twice?

![Two clicks with the same view id reach the counter, and only the first one counts](visuals/click-twice.json)

People tap twice, and servers send again when an answer gets lost. Both clicks have one view id, so the counter remembers the ids of the last hour.

- **Not by person**: if the ad is shown again tomorrow, a click on it counts.
- **Check after the log**, which keeps everything, so a mistake here can be put right.

> **More detail.**
>
> - An hour at the peak is 54 million ids. At about 50 bytes each that is 2.7 GB, or 90 MB for each part.
> - The other choice is to ask a shared cache before the log. If the server marks the view as seen and then crashes, the click is gone for good.
> - Repeats that come hours later are left to the recount.

### What if a click arrives late?

![Kofi's click reaches the log 22 seconds late and still counts in 14:05](visuals/click-late.json)

Count by the time in the click, never by the time you read it. Otherwise one slow server puts clicks into the wrong minute.

- **A minute stays open** for two more minutes. Later clicks wait for the nightly recount.

> **More detail.**
>
> - Measure the two minutes by the times in the clicks, not by the clock on the wall. Otherwise a counter that was down for ten minutes calls everything late.
> - Our server sets the time, as a phone's clock can be wrong.
> - Waiting longer than two minutes catches more late clicks, and costs memory. See [how long to wait](wiki:event-time-and-windows#how-long-to-wait).

### What if a counter crashes?

![A new counter starts from the saved copy, reads eight clicks again and writes the same 39](visuals/click-crash.json)

Two habits make a crash harmless: save the count and the place in the log together, and write totals.

- **Together**: the new counter knows exactly which clicks its count includes.
- **Totals**: it writes "the count is 39", never "add 8", so writing twice does no harm.
- **The cost**: up to 10 seconds of clicks are read again.

> **More detail.**
>
> - The ids it has seen belong in the saved copy too. Without them, a repeat just after the crash would count.
> - Without a copy, the new counter would have to read a whole hour of the log again. Flink calls such a copy a [checkpoint](wiki:state-and-stream-joins#a-checkpoint-lets-it-carry-on).

### What if one ad gets most of the clicks?

![An ad with 4,000 clicks a second is too much for one part, and easy for thirty](visuals/click-busy.json)

More counters don't help, because one ad is in one part. Pick the part of a busy ad by the view id, and all 30 share it.

- **Why the view and not a random part**: a repeat must reach the counter that knows it.
- **The cost**: up to 30 counts for each minute, to add up. So do it for busy ads only.

> **More detail.**
>
> - A count is stored under its ad, minute and part, so two counters never write over each other.
> - Mark an ad as busy when it passes 300 clicks a second. Before a big launch, mark it by hand.
> - Until it is marked, the log may refuse some clicks. The servers keep those and send them later, so they still count.
> - This is a [hot spot](wiki:sharding#hot-spots-and-the-celebrity-problem), and splitting it is the usual cure.

### How do you know the count is right?

![The quick count of 12,972 loses 14 repeats, gains 2 late clicks and becomes 12,960](visuals/click-recount.json)

Count again. The clicks are also copied into files. Every night a simple job counts yesterday from them and replaces the numbers that differ.

- **The bill uses the recount**: 12,960 clicks at €0.50 are €6,480.
- **The cost**: a second program, and 52 GB of files a day.

> **More detail.**
>
> - At 03:00 the job sorts the clicks by view, keeps the first of each, and counts by ad and minute.
> - Read a few hours on both sides of the day too, for late clicks and repeats around midnight.
> - Keep the files as long as a bill can be disputed.
> - A big difference between the two counts means a bug, so raise an alarm.

### How is a year's chart as quick as a day's?

![A year is 4.7 million clicks, 525,600 minutes, 8,760 hours or 365 days](visuals/click-chart.json)

Keep three sizes of count: by minute, hour and day. A chart asks for the size it can show, and no screen has room for 525,600 points.

- **A day by the minute** is 1,440 rows, which is still quick.
- **Sort the rows** by ad, then time, so a chart reads one stretch of the disk.
- **The recount writes hours and days**. For today, add up the minutes.

> **More detail.**
>
> - A [column store](wiki:row-vs-column-storage), such as ClickHouse, keeps each column by itself and is quick at sums over many rows. That pays off when advertisers split by country or device.
> - Its cost shows when a count is replaced. ClickHouse adds the new row and drops the old one some time later, so the query has to ask for the newest (`FINAL`).
> - For charts of one ad only, Postgres with a table for each day, or Cassandra, can do it too.

### The whole design

![The final design: clicks, log, counters and counts, with a nightly recount beside them](visuals/click-design.json)

Everything after the log can fail and start again.

> **More detail.**
>
> - **What to say in order**: a log before the redirect, counts by the minute, the view id against repeats, a recount for the bill, three sizes of count.
> - **Expect a follow-up on several regions**: count in each region and add the counts up. One recount reads the files of all regions.
> - **Expect a follow-up on watching it**: how far the counters are behind the log, and how much the recount changes.
