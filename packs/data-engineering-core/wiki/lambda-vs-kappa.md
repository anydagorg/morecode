+++
title = "Lambda vs Kappa"
topics = ["Streaming"]
order = 5
+++

![Lambda reads the log of clicks into a batch job and a stream job, each with its table, while Kappa has one stream job and one table](visuals/lambda-map.json)

A dashboard wants numbers that are complete **and** fresh. Two ways to get there are known by name. **Lambda** runs a batch path and a stream path side by side. **Kappa** keeps only the stream path, and replays the log to change it.

- **Batch**: works on stored data, all of a period at once.
- **Stream**: works on events as they come.
- **Replay**: reading old events again, with the same or new code.

> **More detail.**
>
> - The names are for shapes of a pipeline, not for products. Many real pipelines are a mix.
> - These are [Quillby](wiki:streaming#the-clicks-in-these-lessons)'s clicks. The figures in this lesson are assumptions.

## Lambda: a batch path and a speed path

![Each click goes into stored files for a nightly batch job and into a speed job, and a query adds their two counts](visuals/lambda-two.json)

Every event goes both ways. The **batch layer** keeps all of them and works out the answer from scratch each night. The **speed layer** counts what has happened since. A query adds the two.

- **Batch view**: from all the events, and hours old.
- **Speed view**: seconds old, and only for the last day or so.
- **One border in time** between them, so that no event counts twice.

> **More detail.**
>
> - At an assumed 40 an hour, the pen goes into 960 baskets a day, and into 7,680 from 1 to 8 November.
> - A [batch job](wiki:batch-processing#what-these-lessons-cover) can read all its input again, so after a bug is fixed, running it again repairs the result.
> - The speed layer may use quicker, rougher methods, as the batch result replaces it.

## The batch result takes over

![The nightly run reaches Monday, so the query stops taking Monday from the speed layer, and its count is thrown away](visuals/lambda-handover.json)

When a batch run is done, its result covers more of the past. The query moves its border forward, and only then is the older part of the speed view thrown away. So a mistake in the speed view lasts only until the batch result covers it.

- **Until the run is done**, the speed layer keeps the day.
- **Then** the query changes its border.
- **After that** the old speed count can go.

> **More detail.**
>
> - A run that takes longer than planned makes the speed layer hold more. It must not drop entries by a fixed age.
> - The tables that the batch job writes and queries read are often called the **serving layer**.
> - The two views can be kept in one store, or in two that the query reads.

## The price: the logic twice

![A rule that leaves out the staff's clicks went into the batch code only, so Monday's 960 falls to 910 at night](visuals/lambda-twice.json)

The rule for what counts is written twice, in two tools. A change has to reach both, or the numbers disagree. Here the rule "leave out staff" reached only the batch code, so the dashboard drops when the batch result arrives.

- **Two sets of code** to write, test and keep alike.
- **Two systems** to run and watch.
- **A merge** in the query that can be wrong.

> **More detail.**
>
> - Tools that run one program over stored and arriving data, such as Spark or Flink, can share much of the code. There are still two jobs to run.
> - How to find where the two answers differ is in [Design a real-time dashboard](wiki:design-realtime-dashboard#live-numbers-against-the-nightly-ones).
> - The batch copy of all events is useful on its own: it is where you go back to.

## Kappa: one path, and replay

![A second job reads the clicks of seven days with the new rule, fills a new table, and the dashboard switches to it](visuals/lambda-replay.json)

There is one job and no batch layer. To change its logic, start a second job with the new code at the oldest event, let it fill a table of its own, and switch over when it has caught up.

- **The log must hold** as far back as you want to redo.
- **Both jobs run** for a while, with two tables.
- **Turn off** side effects, such as emails, in the replay.

> **More detail.**
>
> - By default Kafka keeps events for [7 days](wiki:logs-and-kafka#how-long-to-keep-the-clicks). To redo a year, keep them longer, for instance with tiered storage, or keep a copy in files that the job can read.
> - 7 days are 60.48 million clicks. At 2,100 read and 100 new a second, catching up takes 30,240 seconds.
> - A long history is slow to replay: at these speeds a year of clicks takes about 18 days. Give the new job more machines, or keep a batch path for it.
> - Compaction keeps the last value of each key, so it does not keep the history that a replay of clicks needs.

## Batch, micro-batch or one at a time

![A click of 12:00:03 shows up at 3:00 next day in a nightly job, at 12:00:11 in a micro-batch and at once when worked on alone](visuals/lambda-delay.json)

A stream job can handle events one at a time, or gather what came in a short while into a **micro-batch**. A batch job waits for much more. The longer the wait, the more work is done together, and the older the answer.

- **Micro-batch**: Spark Structured Streaming works so by default.
- **One at a time**: Flink handles each event as it arrives.
- **Batch**: cheapest where the answer may be hours old.

> **More detail.**
>
> - In Spark, a trigger of `10 seconds` starts a micro-batch every 10 seconds. It also has a real-time mode, since version 4.1, for some kinds of query.
> - A machine that runs all day costs more than one that runs an hour a night, even when both do the same sums.

## Ask first how fresh

![Finance takes a day-old answer from a batch job, the dashboard minutes, and the shop page and an alarm need a stream](visuals/lambda-fresh.json)

"Real time" says little. Ask who reads the number and what they do with it, and how old it may be. Then pick the simplest way that meets it, which is often a batch job.

- **A day**: a batch job.
- **Seconds or minutes**: a stream job, often in micro-batches.
- **Under a second**: often one event at a time.

> **More detail.**
>
> - In an interview, ask for the delay in numbers before you draw a stream. A choice between Lambda and Kappa comes after that.
> - Many teams start with batch, and add a stream only for the numbers that need it.
