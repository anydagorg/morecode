+++
title = "Streaming"
topics = ["Streaming"]
overview = "Events counted within seconds: a log that keeps them, and a clock that fits them"
+++

![One click goes from a phone into a log, and from there to a dashboard in seconds and to the warehouse within the hour](visuals/streaming-map.json)

A nightly job reads yesterday, which is finished. A **stream** goes on for ever, and a program that reads it works on each event soon after it happens. The sums are the same. What is new is that the data never ends, and that it comes late and out of order.

- **A log** keeps the events, and lets each program read them in its own time.
- **A clock**: every event has a time of its own, which is not the time it arrives.
- **A failure** in the middle must not lose a click or count it twice.

> **More detail.**
>
> - A table that a job reads from beginning to end is called **bounded** data, and a stream **unbounded**.
> - In an interview, first ask how old the answer may be. A report for the morning meeting doesn't need a stream. An alarm on failed payments does.
> - A stream has to run day and night, and somebody has to be there when it stops. That is its price.

## The clicks in these lessons

![Quillby's clicks: 100 a second, 8.64 million a day, and 30 GB in the log for seven days](visuals/streaming-clicks.json)

These lessons go on with **Quillby**, the [made-up shop of Foundations](wiki:data-foundations#the-shop-in-these-lessons), and with what people do on its site and in its app. The numbers are assumptions.

- **A click** is one event: who, what and when. "Ben opened the pen's page at 12:03."
- **100 clicks a second** is the average, and about 216 for each order.
- **Two readers**: a **counter** for the live dashboard, and a **loader** for the warehouse.

> **More detail.**
>
> - 100 × 86,400 seconds = 8.64 million clicks a day. Divided by 40,000 orders, that is 216.
> - 8.64 million × 500 bytes = 4.32 GB a day, or 30 GB in seven days, before any copies.
> - A real shop has busy evenings and quiet nights. The lessons keep to an even 100 a second, so that the sums stay easy.

## What these lessons cover

- [Logs and Kafka](wiki:logs-and-kafka): a list that keeps every event, and how many readers share it.
- [Event time, windows and late data](wiki:event-time-and-windows): which minute a click belongs to, and when a count of it is finished.
- [Delivery guarantees](wiki:delivery-guarantees): what a crash does to an event, and what "exactly once" covers.
- [State and stream joins](wiki:state-and-stream-joins): what a stream job remembers, and how it matches events.
- [Lambda vs Kappa](wiki:lambda-vs-kappa): one code path or two, and how fresh an answer has to be.
