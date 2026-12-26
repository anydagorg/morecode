+++
title = "Event time, windows and late data"
topics = ["Streaming"]
order = 2
+++

![Ben's click of 12:03 waits in a tunnel and arrives at 12:11, after Cleo's of 12:06](visuals/window-tunnel.json)

An event happens at one time and arrives at another. For most clicks the two are a moment apart, but a phone without a network can make it minutes or days. So a count "by the hour" has to say which time it means.

- **Event time**: when it happened. The click carries it along.
- **Arrival time**: when the log gets it.
- **Processing time**: when the counter works on it, by the counter's own clock.

> **More detail.**
>
> - Flink and Beam use the words event time and processing time. If the counter keeps up, processing time is close to arrival time.
> - Each record in Kafka has a time. By default it is the one the producer gives. A topic can be set to use the broker's clock instead (`message.timestamp.type`).
> - A phone's clock can be wrong. So note the arrival time as well: a click from tomorrow, or one that is a year old, is a clock to distrust.
> - The [ad click counter](wiki:design-ad-click-counter#what-if-a-click-arrives-late) uses its server's clock, as money depends on it.

## Count by when it happened

![A network is down for ten minutes. By arrival the chart has a false rush at 12:15, by event time all four bars are the same](visuals/window-peak.json)

A chart by arrival shows how the clicks travelled. A chart by event time shows what people did. Once all the clicks are in, it comes out the same, whichever way they came and however often you count them again.

- **Event time** for questions about people: sales by hour, visits, busy times.
- **Processing time** for questions about the system: how many clicks does it handle a second?
- **The price of event time**: you have to wait for clicks that are still on their way.

> **More detail.**
>
> - 100 clicks a second for 10 minutes are 60,000. A third of them, 20,000, waited on the phones.
> - Processing time needs no waiting and no memory for old windows. If your events are hardly ever late and a small error does no harm, it is the simpler choice.

## Four ways to cut time

![Dan's five clicks in tumbling, hopping, sliding and session windows, with the number of clicks in each](visuals/window-kinds.json)

A stream has no end, so you count it in pieces, called **windows**. The question tells you which kind you need: for each five minutes, for the last ten, or for each visit.

- **Tumbling**: one after the other, so each click is in one window.
- **Hopping**: they overlap. Here each click is in two of them.
- **Sliding**: looks back from each click. "Has he clicked more than 100 times in 5 minutes?"
- **Session**: goes on until it has been quiet for a while. "What did Dan do in one visit?"

> **More detail.**
>
> - The names differ. Kafka Streams and Flink's SQL say hopping. Beam, Spark and Flink's DataStream API call the same windows sliding. In an interview, give the length and the step.
> - A tumbling or hopping window has its first moment and not its last. A click at 12:05:00 is in the window that begins at 12:05.
> - Many tools make a window when its first click comes. So an empty one gives no row, and not a 0.
> - Many tools cut days in UTC unless you say otherwise. A day in Paris needs an offset or a time zone.
> - A window of an hour that moves on every second puts each click into 3,600 windows. The [top videos](wiki:design-top-videos#slide-the-window) design has a cheaper way.

## When is a window finished?

![The watermark follows three minutes behind the newest click, and closes the window 12:00 to 12:05 when a click of 12:08 arrives](visuals/window-mark.json)

The counter can't know whether a click is still on its way. So it works with a guess, the **watermark**: "I expect nothing older than this any more". When the watermark reaches the end of a window, the window closes.

- **The usual rule**: the newest event time so far, minus a fixed wait. Here it is 3 minutes.
- **It follows the clicks, not the clock on the wall.** After a break, it goes on where it was.
- **It never goes back**, even when an older click arrives.

> **More detail.**
>
> - In Flink the rule is `forBoundedOutOfOrderness(Duration.ofMinutes(3))`, in Spark `withWatermark("time", "3 minutes")`.
> - In Flink, a counter that reads several partitions takes the lowest of their watermarks. One partition without clicks then holds up every window, unless you let Flink leave it out after a while (`withIdleness`).
> - If no clicks come at all, the watermark stands still and the last window stays open.
> - The [high-water mark](wiki:incremental-extraction#copy-only-what-changed) of a nightly run sounds alike and is not the same: it says how far the loading got, and not what may still come.
> - Some tools can also show a number before the window closes: "2 so far". [Design a real-time dashboard](wiki:design-realtime-dashboard#windows-that-are-still-open) does.

## A click that comes too late

![Ben's click of 12:03 arrives after its window has closed. It is dropped, corrects the result, or is set aside](visuals/window-late.json)

However long you wait, some phone stays in its tunnel for longer. A click behind the watermark whose window is closed is **late**. Decide beforehand what happens to it, by what the number is for.

- **Drop it**: fine for a chart of trends.
- **Correct it**: good if whatever shows the result can replace a number.
- **Set it aside**: for bills and reports, where each click counts in the end.

> **More detail.**
>
> - Flink drops late events by default. With `allowedLateness` it keeps the window's count for longer and sends a new result. With `sideOutputLateData` you get the late ones as a stream of their own.
> - Kafka Streams has a **grace period**: how much longer a window takes clicks.
> - A correction is a second result for the same window. Store results by window and product, so that 4 replaces 3. If you add them up, you get 7.
> - You can combine them: correct for an hour, then set aside. The ad click counter does a [recount at night](wiki:design-ad-click-counter#how-do-you-know-the-count-is-right).

## How long to wait

![Waiting 0, 1 or 10 minutes leaves 3,000, 600 or 60 of 30,000 clicks missing, and shows the result at 12:05, 12:06 or 12:15](visuals/window-wait.json)

Waiting longer makes a number more complete, and older. No single wait makes it both fresh and complete. So look at how late your own clicks are, and ask who is waiting for the number.

- **An alarm** has to be quick, and can do without a few clicks.
- **A bill** has to be complete, and can wait until tomorrow.
- **A dashboard** can have both: a quick number first, and a correction later.

> **More detail.**
>
> - Measure it: for a week, take arrival time minus event time for each click. Then choose the wait that, say, 99% of them make.
> - The picture assumes that 90% come at once, 98% within a minute and 99.8% within ten.
> - Waiting costs memory as well, as each open window [keeps its counts](wiki:state-and-stream-joins#a-count-is-state).
> - A nightly job has late rows too, and a simpler way out: it [builds the old day again](wiki:transforming-data#rebuild-only-the-days-that-changed).
> - A full answer in an interview: "Five-minute windows by event time, a watermark one minute behind, corrections for an hour, and the rest by a job at night."
