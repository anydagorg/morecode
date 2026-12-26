+++
title = "Orchestration with DAGs"
topics = ["Pipelines"]
order = 6
+++

![Cron starts the load at 02:15 while the extract is still writing. A DAG starts it only when the extract has succeeded](visuals/dag-cron.json)

A pipeline is a set of steps that have to run in a certain order. An **orchestrator** starts each one, sees how it ends and keeps a record. You tell it the order as a **DAG**, and not as a list of clock times.

- **Task**: one step, such as "copy the orders".
- **DAG** (directed acyclic graph): tasks, arrows for "before", and no loops.
- **Dependency**: by default, a task starts when those before it have succeeded.

> **More detail.**
>
> - Apache Airflow is a widely used orchestrator. There you write a DAG in Python.
> - Cron with wide gaps between the scripts works until the night when one step takes longer than its gap.

## A run, task by task

![Three copies start together, the payments one fails and is tried again, and the tasks that don't need it go on](visuals/dag-run.json)

One execution of a DAG is a **run**. Tasks that don't depend on each other can run side by side. By default, a failed task holds back only the tasks that need it, and the others go on.

- **Retries** are yours to set: by default Airflow tries a task only once.
- **Wait between tries**, so that a busy API or database can recover.
- **A retried task must be [safe to run twice](wiki:idempotency-and-backfills)**.

> **More detail.**
>
> - In Airflow, `retries` sets how often a task is tried again, and `retry_delay` how long it waits, 5 minutes by default.
> - By default a task waits for all the tasks before it to succeed (`all_success`). Other **trigger rules** exist, such as `all_done` for a task that cleans up, or `one_failed` for one that raises an alarm.
> - When a task has failed for good, those that need its success are marked `upstream_failed` and don't run.
> - Airflow judges a run by its last tasks. A last task with `all_done` that succeeds can make a run look successful although a task in the middle failed.
> - Retries help with faults that pass. A bug fails the same way each time. See [which failures to retry](wiki:failure-and-recovery#which-failures-to-retry).

## Who does what

![A scheduler gives tasks to two workers, their states go through an API server into a database, and a web page shows them](visuals/dag-parts.json)

An orchestrator is a few programs around a database. The state of every task is written down, so you can see what happened in the night, and a program that restarts can read where things stand.

- **Scheduler**: decides which run and which task is due.
- **Workers**: run the tasks. How many run at once is limited.
- **Database**: holds the state of every run and task.

> **More detail.**
>
> - In Airflow 3, a **DAG processor** reads the DAG files, and tasks report their state through the **API server**, which also serves the web page. They don't write to the database themselves.
> - Let the orchestrator start and watch the work, and leave the heavy part to the system that holds the data. A task can send a query to the warehouse instead of pulling the rows out.

## Waiting for a file

![A sensor looks for the courier's file every minute and holds a slot. With an event, the arrival of the file starts the load](visuals/dag-wait.json)

Some input comes from outside, at no fixed time. A **sensor** is a task that waits for it by looking again and again. With an **event**, the arrival itself starts the work, and no task has to look.

- **A sensor** suits a source that can't tell you, such as a folder you only read.
- **Set a timeout**: in Airflow a sensor waits up to 7 days unless you do.
- **Free the slot**: waiting sensors that keep their slots can stop other tasks.

> **More detail.**
>
> - An Airflow sensor in `poke` mode, the default, holds a worker slot all the time, and in `reschedule` mode only while it looks. A **deferrable** sensor hands the wait to a **triggerer** process and holds no slot.
> - Airflow starts a DAG on an event through **assets** (called datasets before version 3). A task that names the asset and succeeds, a call to the API or a watcher on a message queue records that it was updated.
> - Airflow doesn't open the data behind an asset. It takes the message at its word.
> - An event can get lost. Also check by a certain time that the file came, as in any [monitoring](wiki:monitoring-and-freshness).

## One DAG or several

![The same four tasks as one DAG, and as two that are joined by the sales table](visuals/dag-split.json)

Keep tasks in one DAG when they share a schedule and an owner. Otherwise split them, and join the DAGs by their **data**: the second one starts when the first has updated a table.

- **Split** by team or by schedule, or when a graph gets too big to read.
- **Don't join DAGs by the clock**: that is cron again.
- **In Airflow** the shared data is named as an **asset**.

> **More detail.**
>
> - In Airflow, the writing task lists the asset in `outlets`, and the other DAG has it as its `schedule`.
> - A DAG that waits for several assets runs, by default, when each has been updated since its last run.
> - A run that an asset starts has no logical date and no data interval. It takes the day from the asset's event, such as from extra information that the writing task attaches.
> - A sensor can also wait for a task in another DAG, with `ExternalTaskSensor`.

## Which day a run is for

![The run for Tuesday 3 November starts on Wednesday: with a data interval it is dated the 3rd, by Airflow 3's default the 4th](visuals/dag-interval.json)

A run also has to know which data it is for. Some schedules give it a **data interval**, a span of time, and date it by its start, the **logical date**. Airflow 3 changed what a plain cron schedule gives.

- **With a data interval**, a run starts when the interval has ended.
- **By default in Airflow 3**, a cron run is dated the time it is due, with an empty interval.
- **Work the day out from the run**, never from `now()`.

> **More detail.**
>
> - The two are **timetables**: `CronDataIntervalTimetable` and, by default, `CronTriggerTimetable`. Airflow 2 used the first kind for a cron string. The setting `create_cron_data_intervals` brings it back.
> - A job written for the old kind may load the day of its logical date. Under the new default that is the day that has only just begun.
> - The interval here runs from 02:00 to 02:00, not from midnight. A job that loads whole days takes a date from the run, and cuts the day in its own time zone.
> - A run started by hand can have an interval that doesn't match the date you gave it.

## Missed runs

![A schedule was off from Friday to Monday: with catchup off only Monday's run is made, with catchup on all three](visuals/dag-catchup.json)

When a schedule has been off for a while, the orchestrator can make each run that was due, or only the latest one. The first is called **catchup**. In Airflow 3 it is off unless you turn it on.

- **On**: each missed time gets a run, for a job that loads one day in each run.
- **Off**: one run. Enough for a job that reads all that changed since its mark.
- **A backfill** is the same work asked for by hand, over dates that you choose.

> **More detail.**
>
> - In Airflow it is set for each DAG with `catchup`. Airflow 2 had it on by default.
> - With catchup on, old runs go first, and tonight's waits behind them for a place under `max_active_runs`. A backfill has a limit of its own, so tonight's run can go beside it. See [a few days at a time](wiki:idempotency-and-backfills#a-backfill-a-few-days-at-a-time).
> - In an interview, give the schedule, the day that each run loads, the retries, and what happens to a missed night.
