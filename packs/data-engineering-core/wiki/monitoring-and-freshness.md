+++
title = "Monitoring and freshness"
topics = ["Quality and operations"]
order = 2
+++

![The shop's read copy stops, the next run finds 0 new rows and every task is green. A monitor sees that the newest order is 29 hours old](visuals/fresh-green.json)

A task is green when its code ran without an error. Whether the table has yesterday in it is another question, and that is the one people care about. **Freshness** is the age of the newest data in a table.

- **Ask the table**, not the task: when was its newest order placed?
- **From outside**: a check inside the run is silent when the run never starts.
- **The [checks of a run](wiki:data-quality-checks)** and a monitor find different faults. Have both.

> **More detail.**
>
> - A count of new rows would have found this one too: 0 is far from a usual Thursday.
> - The read copy is a [second server](wiki:transactions-vs-analytics) that follows the shop's database. Watch how far behind it is, as with a [reader of the log](wiki:change-data-capture#when-the-reader-stops).

## What to watch

![On the Friday of the green run, freshness, volume and run time are out of their range, while failures and cost look fine](visuals/fresh-watch.json)

Five measures show how a night went at Quillby. A team that watches only failed tasks would have seen nothing that Friday.

- **Freshness and volume** are about the data. Start with these two.
- **Run time** is an early sign. A run that is much too short is one, too.
- **Failures** tell you where to look.
- **[Cost](wiki:data-platform-cost)** can jump on a night when all else is fine, such as a query that reads every day again.

> **More detail.**
>
> - Keep each night's values in a table. What is usual, and what is slowly changing, can only be seen from many of them.
> - The checks of the data belong here too: how many warned, and how many failed.
> - Watch few tables well: first those that a decision is made from.

## Fresh by which clock?

![At 07:00 on three mornings: usually both clocks are fresh, with no file both are old, and with yesterday's file again the last load is fresh and the newest delivery old](visuals/fresh-clocks.json)

A table has two ages. The time of the **last load** says that something arrived. The time of the newest **event**, here a parcel at the door, says how far the data reaches. Look at both.

- **Both old**: nothing was loaded. Look at the run, or [for the file](wiki:orchestration#waiting-for-a-file).
- **Only the event is old**: the run works, and its source stands still.
- **Set the limit by the source**: with no deliveries on Sundays, Monday's newest one is from Saturday.

> **More detail.**
>
> - The limits here are for 07:00: 8 hours since the load, 14 since the last parcel. A check at any hour needs over 24 and over 31, more after a Sunday, or it raises false alarms.
> - dbt compares the newest value of a column you name (`loaded_at_field`) with `warn_after` and `error_after`. The command is `dbt freshness` since version 2, for sources and models. Before that it was `dbt source freshness`, for sources only.
> - Snowflake's `FRESHNESS` measures from the newest value of a time column or, without one, from the last change to the table. That second one is a clock of loading.
> - In a stream these two are [event time and processing time](wiki:event-time-and-windows).

## A run that gets slower

![A run ends at 02:40 on 7 December, 03:24 on 18 December, 05:16 on 15 January, 07:04 on 11 February and 08:04 on 26 February](visuals/fresh-creep.json)

Some runs become late slowly. This one gave ten weeks of notice, and nobody had asked for it. So set an alert on the **run time** itself, long before the deadline.

- **Compare with what is usual**: here, more than twice 40 minutes.
- **Look for what grows**: this step reads all the clicks again each night.
- **The repair**: read one day of clicks, and [add it to the days before](wiki:transforming-data#rebuild-only-the-days-that-changed).

> **More detail.**
>
> - The 4 minutes for a day of clicks are an assumption. 84 minutes on 18 December are 40 + 11 × 4.
> - Keep the time of each step, and not only of the whole run. Otherwise you know that it is slower, but not what is.
> - Airflow 3 removed the old SLA setting. Since 3.1 it has **deadline alerts**, still marked as experimental: a time counted from a point such as when the run was queued, and what to do when the run isn't done by then.

## A promise, and a tighter target

![Of 100 mornings, 97 were ready by 07:00 and 99 by 08:00. The team aims for 95 by 07:00 and has promised 90 by 08:00](visuals/fresh-promise.json)

Agree with your readers when the data has to be there. Then ask more of yourself, earlier and on more mornings, so that you miss your own target before you break the promise.

- **SLI**, an indicator: what you measure.
- **SLO**, an objective: the value you want it to have.
- **SLA**, an agreement: a promise, with something that happens if it is broken.

> **More detail.**
>
> - At Quillby, on a late morning the team takes the figures from the shop's database by hand. If the promise is broken, the repair goes before its other work. With an outside customer it is often money.
> - Many teams say "SLA" for any deadline. In an interview, say which of the three you mean.
> - Don't promise 100 of 100. Each extra morning costs more than the last, and some causes are not yours, such as a courier who sends nothing.
> - "Fresh" is one thing to promise. "Complete" is another: 99.9% of the orders, say.

## One cause, one alert

![The courier's file is missing. Seven alerts go out, one from each thing that needs it, or a single one that names the file](visuals/fresh-cause.json)

When a source fails, everything built from it fails or grows old as well. If each of them sends a message, the one that matters is lost among them.

- **Name the first cause**, and list what waits for it.
- **Group** what fails at the same time for the same reason.
- **Who waits** matters more than how many tasks failed.

> **More detail.**
>
> - To do this, the monitor has to know [what is built from what](wiki:catalog-and-lineage#before-a-change-go-downstream). An orchestrator knows that for its own tasks.
> - Prometheus's Alertmanager has both ideas: **grouping** puts alike alerts into one message, and **inhibition** holds back an alert while another one is firing.

## An alert someone can act on

![The first alert says only that task 3 failed. The second one says what is missing, who waits, until when, the first step and the owner](visuals/fresh-alert.json)

Each alert costs someone's attention, and at night their sleep. Write it for a person who has just woken up: what is wrong, who waits for it, and what to try first. If there is nothing to try, don't send one.

- **Tonight or tomorrow?** At Quillby, wake someone only if the 08:00 report would be late.
- **The rest can wait** for working hours, such as 3 orders without a country.
- **Name one team** for each alert. What is everyone's is soon nobody's.

> **More detail.**
>
> - After each alert, ask whether it helped. One that is closed every time without any work should go, or a program should do that work.
> - What to try is often one of three: [retry, go on from the failed step, or restore](wiki:failure-and-recovery).
> - Link to a page with the steps for this alert, a **runbook**. It is written on a quiet day, for whoever is on duty at 02:00.
> - In an interview, end a design with one alert: what it measures, its limit, and who gets it.
