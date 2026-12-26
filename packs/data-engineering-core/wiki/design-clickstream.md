+++
title = "Design clickstream analytics"
topics = ["Case studies"]
order = 5
+++

![Of 1,008,000 sessions on a normal day, 720,000 open a product, 120,000 fill a basket, 54,000 begin the checkout and 36,000 order](visuals/clicks-path.json)

A shop wants to know how visitors move through its site, and where they leave. The shop is [Quillby's](wiki:data-case-studies#the-shops-in-these-designs), on the web and in its app. The site and the app report each click.

## Requirements

![Four questions to answer, and three to leave out](visuals/clicks-scope.json)

These answers steer the shop, and nobody is paid by them. So a figure may be a little off, as long as it is off in the same way every day. Ask that first: it makes the design cheaper.

- **Fresh**: yesterday, by 07:00.
- **Exact**: within a few percent. Money comes from the orders.
- **Kept**: clicks for a year, sessions for 1,000 days.

> **More detail.**
>
> - Ask what "leave" means. Here it is the last step that a visit reached, so somebody who comes back tomorrow is a new visit.
> - Clicks can't be complete. Some browsers block the script that sends them, and some visitors refuse to be measured.
> - A visitor's id can be [personal data](wiki:privacy-and-access#what-counts-as-personal-data), even as a random number: the GDPR names online identifiers. Settle early what may be collected and for how long, with whoever answers for that.

## Sources and scale

![Of 8,640,000 clicks a day 6,048,000 are by people, and they make 1,008,000 sessions and 40,000 orders](visuals/clicks-scale.json)

The clicks come through a log, [as in the lessons](wiki:streaming#the-clicks-in-these-lessons). Almost a third of them are not by people. What is left is small once it is a row for each visit.

- **A click** is 500 bytes: its own number, the visitor, time, page, country and browser, web or app, and the customer if signed in.
- **A year** has 3.2 billion clicks: 1.6 TB as JSON, 394 GB as Parquet.
- **A session** is one visit, 6 clicks on average.

> **More detail.**
>
> - 100 clicks a second less 22 and 8 leave 70: 6.05 million a day, 2.2 billion a year.
> - The **visitor id** is a random number that the site keeps in a cookie, or the app in its own storage. It stands for a browser or a phone, and not for a person.
> - Parquet is assumed to take a quarter of the JSON. See [file formats](wiki:file-formats).
> - 40,000 orders are more than the 36,000 sessions that ordered. Some visits order twice, take a shortcut past a step, or can't be measured.

## Data model

![clicks has a row for each event, sessions a row for each visit, and funnel_days the numbers of each day](visuals/clicks-tables.json)

Most questions are about visits, so give the visit a row of its own. The clicks stay below it for what nobody thought of asking, and a small table above it feeds the charts.

- **`clicks`**: one row is one event, with a mark if a robot sent it.
- **`sessions`**: one row is one visit, with the time of each step.
- **`funnel_days`**: one row is one day, country and device, web or app.

> **More detail.**
>
> - A session has the visitor, the country, web or app, the customer if known, its first and last click, the number of clicks, and when it reached the product, the basket, the checkout and the order.
> - It also keeps the numbers of its orders. Join on them for the money, and take the money from [`sales`](wiki:grain-and-star-schema).
> - `clicks` is stored [by day](wiki:file-layout-and-tuning#a-folder-for-each-day), the day of the click in Berlin.
> - 365 days × 10 countries × 2 devices are 7,300 rows. Each has the sessions that reached each step, which can be added up.

## Pipeline design

![Ella's click gets a number, reaches the table within the hour, and is part of a session and of a daily number by 02:20](visuals/clicks-night.json)

Clicks are loaded every hour, and everything else is made at night. The night always redoes **three days**, since phones send some clicks late. Each day is replaced as a whole, so [a second run](wiki:idempotency-and-backfills) changes nothing.

- **The day of a click** is the day it happened, and not the day it arrived.
- **Its number** makes a second load harmless.
- **Sessions replace sessions.** Nobody repairs a row by hand.

> **More detail.**
>
> - Thursday is redone by the runs of Friday, Saturday and Sunday. A click of Thursday that arrives after them is stored and is in no session. Count these. If there are many, redo more days.
> - The time comes from the phone, and its clock can be wrong. Note the time of arrival too, and set aside a click from tomorrow.
> - A year of sessions can be made again from `clicks`, for instance after the rule for robots has changed. Older ones can't, as their clicks are gone.

## Quality and operations

![On Thursday the clicks have 96% of the web orders, as usual, and 50% of the app's, where 99% is usual](visuals/clicks-check.json)

Missing clicks look like missing visitors, and no run fails. But every order should have left a click, and the shop knows its orders. So compare the two, for the web and the app apart.

- **The usual share** is under 100%. Watch for a change, and not for a gap.
- **Clicks for each session** and the share of robots: a jump means that something new is sending.
- **An event that stops** is often a new version of the app.

> **More detail.**
>
> - 24,768 of 25,800 web orders and 8,600 of 17,200 app orders have a click. Together that is 78%, where 97% is usual.
> - Agree on names and fields of the events with those who build the app, in a [contract](wiki:schema-changes-and-contracts#a-data-contract).
> - Clicks that were never sent can't be loaded later. Mark those days in the report, so that nobody reads the dip as bad sales.

## Deep dives

### Sessions out of single clicks

![Ella's four clicks make two sessions, until a fifth from between them arrives and joins them into one](visuals/clicks-gap.json)

No click says "I am leaving". So a rule decides: 30 quiet minutes end a visit. That is a habit and not a law, and the default of Google Analytics. Choose a number and keep it.

```sql
WITH gaps AS (
  SELECT visitor_id, event_id, at,
         at - LAG(at) OVER (PARTITION BY visitor_id
                            ORDER BY at, event_id) AS since_last
  FROM people_clicks
)
SELECT visitor_id, event_id, at, since_last,
       SUM(CASE WHEN since_last < INTERVAL '30 minutes'
                THEN 0 ELSE 1 END)
         OVER (PARTITION BY visitor_id
               ORDER BY at, event_id) AS session
FROM gaps;
```

![Nina's session runs over midnight and counts on Thursday, Raul's is still open when the run starts, and Sara's is Friday's](visuals/clicks-midnight.json)

A visit doesn't stop at midnight, so don't cut it there. It counts on the day it **began**. One that is still going on at 02:00 is marked as open, and the next night cuts it again.

> **More detail.**
>
> - `people_clicks` is `clicks` without the robots, each number once.
> - The run also reads the 30 minutes before its first day. A click there, less than 30 minutes before the same visitor's first click of that day, shows that both are of one visit.
> - A stream can do this with [session windows](wiki:event-time-and-windows#four-ways-to-cut-time). In Flink, windows closer than the gap are merged. With `allowedLateness` set, a late click can still join two sessions it has already reported, and a new result follows, so the two old ones have to be replaced.
> - Spark promises not to drop a click that is less late than the watermark's delay. A later one may be dropped, and then the two sessions stay two. In its default output mode a session goes out once, when the watermark has passed its end.
> - How long the last page was read is unknown, because nothing comes after it. A visit of one click has a length of 0.

### A visitor who signs in halfway

![Omar signs in after two clicks, which count for him, and Lena's sign-in on the same computer begins another session](visuals/clicks-signin.json)

The visitor id is of a browser, and the customer is of a person. When a customer signs in, the whole session gets that customer. Go no further back: last week's visits from this computer may have been somebody else's.

- **Changed**: the customer of the session.
- **Not changed**: the clicks, and earlier sessions.
- **Two devices** are two visitors until both have signed in. After that they are two sessions of one customer.

> **More detail.**
>
> - The query above needs one more rule: a click with another customer than the last known one begins a session too.
> - A click between Omar's sign-out and Lena's sign-in would still count for Omar. Nothing in the data says whose it was.
> - To count people, take the customer, or the visitor id where there is none. Ella on Monday without signing in and on Tuesday with it is still counted as two.
> - If a customer asks to be forgotten, their rows have to go from `clicks` and `sessions`, and [from old versions and backups](wiki:privacy-and-access#delete-my-data). Keep the visitor id out of `funnel_days`, and there is nothing of theirs to find there.

### Robots and repeated events

![Of five events in one minute two count: one was sent twice, one is a crawler's and one a reseller's program](visuals/clicks-robots.json)

Two rows that look alike can be one click sent twice, or two real clicks. Only a number that the app gives each click can tell. For robots there is no such proof, so use rules, and keep what they mark.

- **Says so**: many crawlers name themselves in the browser field.
- **Known**: the [reseller's program](wiki:data-skew#where-skew-comes-from) signs in.
- **Too fast**: over 600 clicks an hour, say, for a whole hour.

> **More detail.**
>
> - A robot that behaves like a person stays in. So "clicks by people" is an estimate, and it goes down when a rule gets better.
> - Google Analytics leaves out known robots with a list of the Interactive Advertising Bureau and its own research. It can't be turned off, and it doesn't show how many there were.
> - The browser field can lie the other way too: anyone can write `Googlebot` there. Google explains how to check it by its address.
> - One tap that a faulty page reports twice, with two numbers, can't be told from two taps.

### A funnel over billions of rows

![Four sessions with the time of each step, and a year's funnel that reads 15 GB of sessions in place of 1.6 TB of clicks](visuals/clicks-funnel.json)

A funnel has an **order** and a **time limit**. Here a step counts only after the one before it, and within the same visit. Work that out once, as the session is cut, and a year's funnel is a sum over one table.

- **The cost**: the steps are fixed. A new step means going back to `clicks`.
- **A shortcut** breaks the order: "Order again" skips the product page. Count those visits apart.

![Visitors of three days add up to five, although only three people came](visuals/clicks-visitors.json)

Sessions of seven days can be added up, and **visitors can't**: whoever comes twice is counted twice. Count the week's visitors from the sessions, or keep a **sketch** for each day, a small summary that can be merged.

> **More detail.**
>
> - `funnel_days` has this funnel in 7,300 rows. Read `sessions` for a split that those rows don't have.
> - The 158 GB assume 10 equal columns of Parquet, of which the funnel reads 4.
> - 368 million sessions × 5 columns × 8 bytes = 15 GB before compression. Day, product, basket, checkout and order are the five.
> - The clicks also need a shuffle by visitor for the same answer. The sessions don't.
> - Some engines have a function for funnels. ClickHouse's `windowFunnel` takes the steps in order and a time limit, and gives how far each visitor came. It suits a limit such as "within 7 days".
> - A usual sketch is **HyperLogLog**. In Snowflake, `APPROX_COUNT_DISTINCT` uses it and is off by 1.6% on average, and `HLL_COMBINE` merges the sketches of several days. One takes 4 KB at most.
> - A sketch is no way to find or delete a person, and none to count money.

### The whole design

![The final design: site and app, a topic, clicks loaded every hour, then sessions and daily numbers every night](visuals/clicks-design.json)

Keep the clicks as they came, and make visits from them by rules that you can change.

> **More detail.**
>
> - **What to say in order**: how exact, one row for each visit, a number for each click, 30 minutes, three days again each night, and the orders as a check.
> - **Expect a follow-up on seconds**: a stream job can count the clicks of the last minutes. See [the real-time dashboard](wiki:design-realtime-dashboard). Visits that are finished still come at night.
> - **Expect a follow-up on advertising**: note where each visit came from in its row. Which of five visits "earned" an order is a rule of the business.
> - **Expect a follow-up on ten times the clicks**: the days are independent up to one visit at the border, so more machines can cut more days side by side.
