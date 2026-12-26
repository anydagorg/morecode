+++
title = "Failure and recovery"
topics = ["Quality and operations"]
order = 4
+++

![A dropped connection is tried again, a failed step is run again from there, and wrong rows are restored and loaded again](visuals/recover-map.json)

Sooner or later a night goes wrong. What helps depends on what broke: a fault that passes by itself, a run that stops halfway, or wrong rows that are already in a table. Find out which it is before you act.

- **Retry** when the fault passes by itself.
- **Run again from the step** that failed, once its cause is fixed.
- **Restore and load again** when wrong data got in. This is the slow one.

> **More detail.**
>
> - A run that stops is the kinder failure: what readers see is old, but not wrong. A [freshness check](wiki:monitoring-and-freshness) notices old. Wrong needs a check of its own.

## Retry, and wait longer each time

![A job asks the payments API for a page. Three tries get no answer, each followed by a longer wait, and the fourth gets the page](visuals/recover-retry.json)

Some faults are over in seconds: a dropped connection, a busy server. The same call a moment later works. So try again by itself, but with a pause, and a longer one each time, so that a server in trouble isn't hit harder.

- **Backoff**: about 1, 2, then 4 seconds. Each wait doubles.
- **Jitter**: a random extra, so that callers who failed together don't all come back together.
- **A limit** to the tries. After the last one, fail and tell someone.
- **Only what is safe to repeat.** Reading a page is. A payment needs an [id that the other side knows](wiki:delivery-guarantees#what-exactly-once-covers).

> **More detail.**
>
> - In Airflow a task is tried once unless `retries` asks for more, and the pause, `retry_delay`, is 5 minutes: see [a run, task by task](wiki:orchestration#a-run-task-by-task). With `retry_exponential_backoff=2` the pauses grow and are spread out, up to `max_retry_delay`.
> - Retries inside retries multiply: 5 tries in your code, in a task that runs 3 times, can make 15 calls.

## Which failures to retry

![A timeout, a 429, a 503 and a lock are worth another try. A 401, a 400, an SQL error and a failed check are not](visuals/recover-worth.json)

Ask one question: could the very same call work later? A server that is busy may. A wrong password will not, however long you wait, and every try delays the message that somebody has to fix it.

- **429** (too many requests) and **503** (not available): wait, then try. If the answer says how long, in `Retry-After`, wait that long.
- **401 and 400**: fix the key or the request first.
- **No answer isn't a "no"**: the call may have done its work, and only the answer got lost.
- **A failed [check](wiki:data-quality-checks)** is not a network fault. Look at the rows.

> **More detail.**
>
> - `Retry-After` holds a number of seconds or a date. A 429 or a 503 may carry it, and need not.
> - Others can be worth a try too, such as 502 and 504 from a server in between. Read what the service that you call says.
> - In Airflow, raising `AirflowFailException` fails a task at once, whatever tries were left.

## Go on from the failed step

![Six steps, of which the fourth fails. Hours later the run goes on from the fourth and publishes at 06:52](visuals/recover-restart.json)

A nightly run is a chain of steps. When step 4 fails, the first three have done their work already. If each left its result somewhere that lasts, the run can go on from step 4, and the morning is saved.

- **Each step keeps its output**, in a table or a file, not only in memory.
- **Each step can run twice** without harm: see [idempotency](wiki:idempotency-and-backfills).
- **Fix the cause first.** The same bad value fails the same way.
- **Look at the inputs**: if a source was corrected since, start earlier.

> **More detail.**
>
> - In Airflow you **clear** the failed task and those downstream of it. They run again, and the tasks that succeeded stay as they are. If Airflow takes its DAGs from Git as a versioned bundle, a cleared task runs the code of its first run, unless you ask for the latest version.
> - The times of the steps are assumptions: 8, 6, 4, 10, 8 and 4 minutes. From 06:30 the last three take 22.

## A bad deploy, a week later

![A new version of the job has written wrong amounts for a week. The job is paused, the table is rebuilt in a copy from the version before, checked and swapped in](visuals/recover-restore.json)

A new version of the job takes each discount off twice, in old rows too, and nobody sees it for a week. Running it again won't help, and you can't be sure which rows it changed. So go back to before it, and load forward with a fixed job.

- **Stop the damage**: pause the job, and say which figures are wrong.
- **Restore to a copy**: the old version lacks the week's good changes, and nobody should read a table half repaired.
- **[Backfill](wiki:idempotency-and-backfills) the copy** from raw data, which the bad job never wrote.
- **Check, then swap**, and rebuild what is [made from the table](wiki:catalog-and-lineage#before-a-change-go-downstream).

> **More detail.**
>
> - The old version can come from the table's [time travel](wiki:warehouse-lake-lakehouse#time-travel) if that still reaches far enough, or else from a backup. Here the last good version is the one before the bad run in the night to the 9th. On the 15th that is six days back: beyond Snowflake's default of 1 day, and still within BigQuery's 7, if you don't wait.
> - Restoring over the live table is quicker, but takes the week's good changes away until they are loaded again.
> - List what was fixed by hand in that week. No job will load it again.

## RPO and RTO

![A backup at 02:00, a failure at 14:00 and the service back at 17:00: 12 hours of writes lost against an RPO of 24, and 3 hours down against an RTO of 4](visuals/recover-rpo.json)

The **RPO**, recovery point objective, is how much recent data you may lose. The **RTO**, recovery time objective, is how long you may be down. Agree both with those who use the data, before anything breaks.

- **RPO counts backwards**, from the failure to the newest copy you can restore.
- **RTO counts forwards**, from the failure until the service is back.
- **They are targets**, not what will happen. Here 12 hours and 3 hours were inside them.
- **Tighter costs more**: copies more often, and machines that stand ready.

> **More detail.**
>
> - "Lost" means written after the backup and held nowhere else. What can be loaded again from its source is late, not lost.
> - Different data, different targets: `sales` can be built again from the shop's data, and what people typed by hand can't.
> - You learn your real figures only from a restore that you have tried.

## A copy is not a backup

![A wrong delete found after three weeks: the replica copied it, old versions reach back 7 days, and a backup kept 35 days still has the rows](visuals/recover-copy.json)

A clean-up job with a wrong date removes November from `sales`. A [**replica**](wiki:transactions-vs-analytics#when-a-read-copy-is-enough), a second copy that follows every change, removes it too, within seconds. It guards against a dead machine, not a wrong command.

- **What copies changes copies mistakes**: a replica, or a synced folder.
- **Old versions** of a table reach back a limited time, and can go when the table goes.
- **A backup** is a copy from a certain moment that later changes can't touch, kept apart and for as long as you choose.
- **Try restoring one**, on a date in the calendar.

> **More detail.**
>
> - Old versions, by default: Snowflake keeps 1 day (up to 90 with Enterprise Edition), BigQuery 7 days (you can set 2 to 7). Delta Lake keeps 30 days of log, but `VACUUM` deletes files that left the table over 7 days ago. In Iceberg, expiring snapshots removes those older than 5 days.
> - Within that time, Snowflake's `UNDROP TABLE` brings a dropped table back. In BigQuery you copy the table as it was before the delete.
> - A BigQuery **table snapshot** keeps a table as it was for as long as you want.

## Review it afterwards

![The review of the bad deploy: what happened, why nobody saw it, and a new check with an owner and a date](visuals/recover-review.json)

When all is right again, write down what happened while people remember it. The aim is to change the system, so that the same mistake is caught, or can't be made. Asking whose fault it was does neither.

- **What happened**, with times: deployed, first bad run, found, repaired.
- **Why it wasn't caught**: here no check compared the revenue with the shop's.
- **A change with an owner and a date**, not "be more careful".
- **About the system**, not about the person who pressed deploy.

> **More detail.**
>
> - The new check compares each day's revenue in `sales` with the shop's own figure. A volume check could not see amounts that are only a bit low.
> - Ask "why?" more than once: why did no test see it, and why did it run a week?
> - Write one when nothing was harmed, too. A near miss teaches the same, with nothing to repair.
