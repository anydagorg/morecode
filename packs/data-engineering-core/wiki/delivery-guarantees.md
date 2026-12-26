+++
title = "Delivery guarantees"
topics = ["Streaming"]
order = 3
+++

![A reader takes an order from a topic, writes it on the packing list and saves its offset, and a crash can fall between the two writes](visuals/deliver-map.json)

A reader of a log does two things with each event: the work, and noting how far it got. It can stop between the two. A **delivery guarantee** says what that does to the result: an event is lost, done twice, or neither.

- **Commit**: to save the offset. In Kafka it is that of the **next** event to read.
- **At most once**: an event can be lost, and is not done twice.
- **At least once**: no event is skipped, and one can be done twice.
- **Exactly once**: each event changes the result once.

> **More detail.**
>
> - Each new order of [Quillby](wiki:streaming#the-clicks-in-these-lessons) goes into the topic `orders`, sent by a producer. The pictures follow one partition.
> - By default Kafka's consumer commits on its own, every 5 seconds (`enable.auto.commit`). That is at least once only if the reader finishes all it has fetched before it asks for more. If it hands events to another thread, the saved offset can run ahead of the work, and events are lost.
> - Keeping an event safe in the log is another matter: it needs copies on several brokers.

## Writing it once into the log

![The shop sends order 6002, the reply is lost, it sends it again with the same number, and the log still holds it once](visuals/deliver-send.json)

A producer that hears nothing back can't know whether its event arrived, so it sends it again. Kafka's producer numbers its messages, and the broker doesn't write a number it already has.

- **On by default** (`enable.idempotence`). It needs `acks=all`, also the default.
- **It covers the producer's own resends**, not a program that sends the order a second time.

> **More detail.**
>
> - The broker gives each producer an ID, and checks the numbers for each partition.
> - Without a transactional id, a producer that restarts gets a new ID. What it sends again after that is written twice, unless you use transactions and your program knows what is already done.
> - So a reader can meet the same order twice even with this check on.

## Offset first: at most once

![A reader saves offset 22 before it has listed order 6002, crashes, and starts again at 6003, so 6002 is lost](visuals/deliver-lost.json)

Save the new offset, then do the work. A crash between the two leaves a saved offset that is past an order nobody handled. Nothing is done twice, and something can be missing.

- **Fits** numbers where a small gap does no harm, such as a live count of page views.
- **Doesn't fit** orders, payments or stock.

> **More detail.**
>
> - With idempotence on, the producer's own resends add no copy. For at most once on the whole way, the program must not send the order again itself.
> - A crash is one way to get there. A reader that hands over its partition after it has committed, and drops the work it had not done, leaves the same gap.

## Work first: at least once

![A reader lists order 6002, crashes before it saves the offset, reads it again and lists it a second time](visuals/deliver-twice.json)

Do the work, then save the offset. After a crash between the two, the next reader does the work again. Nothing is skipped, and some events are done twice. It is what Kafka promises unless you set things up otherwise.

- **Commit after the work**, not before it.
- **Expect repeats** after a crash, and after a [rebalance](wiki:logs-and-kafka#a-group-shares-the-work).

> **More detail.**
>
> - How much comes twice depends on how often you commit. Committing after each event repeats little and costs more. Committing every few seconds is cheaper and repeats more.

## Save the result and the offset together

![The day's total and the next offset are saved in one database transaction, so a crash rolls both back and each order counts once](visuals/deliver-together.json)

If the result lives in a database, keep the offset there too, and change both in **one transaction**. Then no crash can save one without the other. On a new start the reader asks the database where it was.

- **Start** from the offset in the database, not from the one Kafka has.
- **Both writes in one transaction.** Two stores make two writes again.

> **More detail.**
>
> - In Kafka, turn auto commit off, and set the position with `seek` when the reader starts or is given a partition.
> - There is one offset for each partition, so a topic with three has three rows.
> - Flink and Spark keep the offsets with their counts in a [checkpoint](wiki:state-and-stream-joins#a-checkpoint-lets-it-carry-on).

## A second time without harm

![The same crash, but the packing list holds one line for each order number, so reading order 6002 again changes nothing](visuals/deliver-upsert.json)

You can also let an event come twice and make the second time change nothing. Such a write is **idempotent**. The packing list holds one line for each order number, so the second 6002 finds its line there.

- **Safe**: set a value, or add a row under a key that the event brings.
- **Not safe**: "add €12 to the total", or a new random id at each write.

> **More detail.**
>
> - In PostgreSQL: `INSERT … ON CONFLICT (order_id) DO NOTHING`. Writing the whole line over instead would put a packed parcel back to "to pack".
> - Jobs that run twice over a day of data are made safe in the same way: see [Idempotency and backfills](wiki:idempotency-and-backfills).

## What exactly once covers

![Exactly once holds from a topic to a topic with a transaction and into a database that takes part, but an email can be sent twice](visuals/deliver-scope.json)

A program that reads one topic and writes another can put its output and its offset in one Kafka **transaction**. Outside Kafka the other side has to help. An email or a payment can't be taken back.

- **Topic to topic**: transactions, and readers set to `read_committed`.
- **Into a database**: the offset with the result, or a write that can repeat.
- **Into an email or another service**: it can happen twice, unless the service checks a key.

> **More detail.**
>
> - A consumer is set to `read_uncommitted` by default (`isolation.level`), so it also reads what an aborted transaction wrote.
> - Kafka Streams does this with `processing.guarantee=exactly_once_v2`. Its default is `at_least_once`.
> - Flink's Kafka sink promises nothing by default in the DataStream API, and is at least once in SQL, with checkpoints on. Set to exactly once, it commits its transactions at each checkpoint, and `read_committed` readers see the output only then.
> - Spark Structured Streaming reaches it with a source that can be read again and a sink that can take a write twice. Its `foreachBatch` is at least once on its own.
> - It doesn't mean that the code runs once. An event can be worked on twice and still count once.
> - A service can take an [idempotency key](wiki:api-design#methods-and-idempotency) and act once for each key.

## How to choose

![Page views can use either guarantee, the packing list needs a key, the day's total goes with its offset and the order email needs a record](visuals/deliver-choose.json)

Start from the harm that a lost event and a repeated one would do. Where both do little, take the simplest. Where not, take at least once and make the repeat harmless, or save the result with the offset.

- **Live views**: either will do.
- **Packing list**: at least once, with the order number as the key.
- **Order email**: at least once, record what was sent, and send a key if the mail service takes one.

> **More detail.**
>
> - Noting "sent" after the email leaves a gap: a crash in between sends it again. Noting it before can lose the email. A key that the mail service checks closes the gap.
> - In an interview, if you say "exactly once", say from where to where.
