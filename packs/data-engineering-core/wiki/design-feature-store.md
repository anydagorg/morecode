+++
title = "Design a feature store"
topics = ["Case studies"]
order = 8
+++

![A table of old baskets with orders, clicks and whether the customer ordered, and Iris's two numbers now, with a chance of 40% to order](visuals/feature-two.json)

[Quillby](wiki:data-case-studies#the-shops-in-these-designs) wants to offer free delivery to those who seem about to leave without an order. A program learns from a year of baskets, then judges Iris's in milliseconds. Both need the same numbers: a **feature store** keeps them.

## Requirements

![Four questions to answer, and three to leave out](visuals/feature-scope.json)

You need no machine learning for this, only four words. The first three are at work in the first picture of this page, and the fourth is what goes wrong most easily.

- **A model** is a rule worked out from examples. It turns some numbers into a guess.
- **A feature** is one of those numbers: orders in the last 90 days.
- **A label** is what really happened, and what the model should guess: ordered, or not.
- **Leaking** is when an example holds something that nobody knew at that moment.

> **More detail.**
>
> - Ask how fresh each feature has to be. Here orders may be a day old, and clicks a minute.
> - Ask what happens without an answer. Here the page shows no offer after 50 ms, and the shop goes on selling.
> - With one model that runs once a night, a table in the warehouse is enough. The store pays off when models answer live, or when several share features.

## Sources and scale

![One row for each customer and day makes 730 million a year; there are 21.9 million baskets to learn from and 2 million rows online](visuals/feature-scale.json)

The same numbers have two very different readers. Training reads millions of rows and may take an hour. The page reads **one row** and has 5 ms. A warehouse is made for the first, and a store of keys and values for the second.

- **Offline**: 134 GB a year, for the nightly values of 20 features.
- **Online**: 2 million rows, 352 MB, so it fits into memory.

> **More detail.**
>
> - 2 million customers × 365 days = 730 million rows, each of 23 columns of 8 bytes before compression: the customer, two times and 20 features.
> - 60,000 baskets a day are fewer than one a second. Even ten times that, in a busy minute, is fewer than ten a second.
> - The sources are the shop's `orders` and the topic `clicks`, both [as before](wiki:data-case-studies#the-shops-in-these-designs).
> - Redis and DynamoDB are two such online stores. DynamoDB's documentation speaks of single-digit milliseconds.

## Data model

![One definition of each feature fills the offline store with every value and the online store with the newest](visuals/feature-tables.json)

Write each feature down once, and let that one definition fill two stores. Each value has **two times**: the day it counts to, and the moment from which the shop could read it.

- **`feature_values`**: one row is what one run gave for one customer, with `counts_to` and `known_from`. Rows are only added.
- **`features_now`**: one row is one customer, with the newest values.
- **`training_rows`**: one row is one basket, with its features and its label.

> **More detail.**
>
> - A definition has a name, an owner, the query, how old a value may be, and what an empty one means. The list of them is a [catalog](wiki:catalog-and-lineage): before you build a feature, look whether it is there.
> - A changed definition is a new feature with a new name, such as `orders_90d_v2`. A model must go on getting what it learned with.
> - Values from a stream go into a table of the same form, with a row for each new number.
> - A feature about products or shops has a table of its own, with the product or the shop as its key.
> - The [bank's balances](wiki:design-bank-balances#a-correction-to-a-closed-day) keep two times too. Here the second is the moment from which a value could be read, and not a day.

## Pipeline design

![Iris's order of Monday is counted at night, can be read from 02:30, and is read on Tuesday at 14:20](visuals/feature-way.json)

The night works out each value **once**, writes it offline, and copies the newest ones online. The page asks no database to count anything: it reads what is ready.

- **One question for all 20 features.** Twenty small ones would take twenty trips.
- **Only a newer value replaces one online**, so [an old run](wiki:idempotency-and-backfills) does no harm.
- **What the page has read is kept**, for the check below.

> **More detail.**
>
> - `known_from` is empty at first, and filled in when the copy is done. If the copy is two hours late, the time says so.
> - The 5 ms are an assumption, and part of the 50 that the offer may take. Measure the slowest 1 in 100 as well as the average.
> - If the night fails, the shop goes on with yesterday's values until they are too old. See [below](#an-offline-store-and-an-online-one-that-agree).
> - SageMaker's online store works by that rule too: it keeps the record with the latest event time, and the offline store keeps all of them.

## Quality and operations

![The served average order is €31 where the definition gives €25, and 97% of the baskets differ](visuals/feature-check.json)

A wrong feature makes no error: the model answers as quickly as ever, and worse. So each night, take what the page was served, work it out again from the definition as of that moment, and **compare**.

- **By feature**, with a limit for each. Clicks may differ a little, and orders hardly at all.
- **Watch the values too**: how many are empty, and whether the average jumps.
- **The guesses last**: whether they were right is known only later.

> **More detail.**
>
> - This difference between training and serving is called **training-serving skew**.
> - Also compare this week's values with those the model learned from. Christmas moves them, and then nothing is broken, but the model may need newer examples.
> - A sample of 1 in 100 baskets is enough to find a fault in all of them. A rare one needs more.

## Deep dives

### Features as they were at the time

![Three nightly rows for Iris; for a basket on Tuesday at 14:20 the row known by then says 3, and the row of Tuesday says 4](visuals/feature-asof.json)

An example must hold what the page would have read at that moment. So don't join by the day. For each basket, take the newest row that was **known** by then:

```sql
SELECT b.basket_id, b.ordered, f.orders_90d
FROM baskets b
LEFT JOIN LATERAL (
  SELECT v.orders_90d FROM feature_values v
  WHERE v.customer_id = b.customer_id
    AND v.known_from <= b.opened_at
  ORDER BY v.counts_to DESC, v.known_from DESC
  LIMIT 1
) f ON TRUE;
```

![With the leak the model is right 94 times in 100 in the test and 66 in the shop; without it 75 and 74](visuals/feature-leak.json)

A leak looks like success. The 4 is only there because Iris ordered, so the model learns to read the answer. In the shop it gets a 3, and does worse than somebody who always says "no".

> **More detail.**
>
> - The [age limit](#an-offline-store-and-an-online-one-that-agree) belongs in the query too, such as `AND v.known_from > b.opened_at - INTERVAL '2 days'`. Age counts from `known_from`.
> - This is a **point-in-time join**. Snowflake has `ASOF JOIN` for it.
> - Check which time a tool compares. Feast's join looks at the time of the event by default, so a value that was added later can get in. `filter_by_created_timestamp=True` leaves those out, in the offline stores that support it.
> - A test on baskets that are later than all examples is closer to the shop than a random part of them.
> - Suspect any feature that is far better than the others. It may know the label.
> - Parcels sent back are another trap: whether an order came back is known weeks after it.

### An offline store and an online one that agree

![After a failed copy, for a customer who never ordered and with a value that is too old, the two stores say different things](visuals/feature-differ.json)

One definition that everybody uses leaves no second program to count differently. It doesn't make the stores equal at every moment. Decide once what "empty" means, and use it on both sides.

![At 14:20 the orders are 12 hours old and the clicks 1 minute, within their limits; the returns are 3 days old and read as unknown](visuals/feature-old.json)

Each feature gets an **age limit**, a time to live. Past it, the page reads "unknown" and not an old number. Training needs the same limit, or the model never learns what "unknown" means.

> **More detail.**
>
> - Write every customer every night, also those whose value is the same. Otherwise good values get too old.
> - "No clicks" is 0, and "the job has stopped" is unknown. A 0 is written once and then grows old. So for clicks the limit counts from the job's last sign of life, such as a test click, as on the [dashboard](wiki:design-realtime-dashboard#quality-and-operations).
> - The limits of tools often hold on one side only. In Feast, `ttl` is how far back training looks, and online an older value still comes back, marked `OUTSIDE_MAX_AGE`. In Databricks, `lookback_window` has no limit by default, holds for training and batch, and not for online reads.
> - Expiry in the store is for tidying up. Redis doesn't return an expired key. DynamoDB deletes expired items within a few days, typically, so look at the time yourself.

### A feature that is minutes old

![A stream job counts Iris's clicks of the last ten minutes and writes each new number online and offline](visuals/feature-minutes.json)

The nightly job can't know what Iris did ten minutes ago. A [stream job](wiki:state-and-stream-joins#a-count-is-state) counts her clicks as they come. It writes to **both** stores, or there is nothing to learn from later.

- **The number has to fall too**, when a click gets too old and no new one comes.
- **The price**: a job that [always runs](wiki:lambda-vs-kappa#ask-first-how-fresh), for a few features.

> **More detail.**
>
> - Another way is to store a count for each minute, and to add up the last ten when the page asks. Then nothing has to fall.
> - A click counts by the time it happened. One that arrives late is missing in what the page read, and so it has to be missing in the example. `known_from` sees to that.
> - Each click changes the number twice, when it comes and when it gets too old. If half of the 6 million clicks a day are by customers who are signed in, that is 6 million rows a day offline. A row per basket, with what was read, is far less.
> - Before you build the job, find out if the feature helps. Work it out for old baskets from the stored clicks, and train with and without it.

### A backfill for a new feature

![The new feature clicks_7d is worked out for past nights: Ella had five clicks on Thursday, but only four had arrived by that night](visuals/feature-backfill.json)

A new feature starts with no past, so nobody can train with it for months. [Work it out](wiki:idempotency-and-backfills#a-backfill-a-few-days-at-a-time) for the old nights from the raw rows, and use only what **had arrived** by then.

- **`known_from`** is the run in which it would have been ready, and never earlier.
- **`made_on`** says that it was made later, so you can leave these rows out.

> **More detail.**
>
> - The raw clicks need their time of arrival for this. If they don't have it, count only up to some hours before the night, and say that it is a guess.
> - A source that only has its state of today can't be used this way. The customer's address of today isn't what it was in March. Take it from a [history](wiki:slowly-changing-dimensions) that also says when each version arrived, or begin today: a [correction](wiki:late-arriving-data#a-correction-splits-a-version) changes the past of one that doesn't.
> - How far back? As far as the raw rows go. The clicks are kept for a year, and in the topic only for 7 days.
> - The other way is to wait: log the new feature from today and train in some months. What was served can't leak, but you pay with time.
> - Don't copy these old values online. Only the newest belongs there.

### The whole design

![The final design: a nightly job and a stream job write to both stores, training and the page read them, and a check compares](visuals/feature-design.json)

One definition, two stores, and two times on every value.

> **More detail.**
>
> - **What to say in order**: who reads, one definition, all values offline and the newest online, `known_from`, age limits, a stream only for what must be fresh, a backfill that doesn't cheat, and what was served against what should have been.
> - **Expect a follow-up on ten times the baskets**: the online store is cut by customer, so [more machines](wiki:sharding) share it.
> - **Expect a follow-up on a customer who asks to be deleted**: the rows have the customer's number in both stores, in the training rows and in what was served, so they can be found. A [customer 360](wiki:design-customer-360#personal-data-consent-and-deletion) says which numbers, and [Privacy and access](wiki:privacy-and-access#delete-my-data) how long copies live on. Whether a trained model has to be made again is for lawyers to say.
> - **Expect a follow-up on visitors who aren't signed in**: use features of the visit only, such as its clicks, and "unknown" for the rest.
