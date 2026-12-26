+++
title = "Design a top K videos service"
topics = ["Case studies"]
order = 18
+++

![Penguin race leads the last hour at 15:05 and is fourth a minute later](visuals/top-lists.json)

A video site shows its K most watched videos, such as the top 10 or the top 100. New views count, and old views have to leave the count again. That second half makes the interview hard.

## Functional requirements

![Three features the system must have, one to offer and three to leave out](visuals/top-scope.json)

Which K videos have the most views in the last hour, day or month, or of all time? Settle two things first.

- **How large K can be**: we say 100.
- **What "the last hour" is**: we say the past 60 minutes, so the window slides.
- **A fixed hour**, such as 14:00 to 15:00, would be easier.

> **More detail.**
>
> - Good questions to ask: must the counts be exact? How old may a list be? Which countries get their own list?
> - This page answers: exact, two minutes for the last hour, and none yet.

## Non-functional requirements

![100,000 views a second, 300,000 at the peak, and 20,000 requests for a list](visuals/top-load.json)

Everybody asks for the same four lists, so each can be made once. The hard work is counting the views.

- **Fresh**: the last hour is two minutes behind at most.
- **Quick**: a list in under 50 ms.
- **Exact**: no estimates, for now.
- **Never empty**: better an old list than none.

> **More detail.**
>
> - 100,000 views a second are 8.6 billion a day. See [estimation](wiki:back-of-the-envelope).
> - Our assumptions: 2 billion videos. Of those, 40 million are watched in an hour, 300 million in a day and 1 billion in a month.
> - A total takes about 40 bytes in memory, so the hour needs 1.6 GB, the day 12, the month 40 and all time 80. That is 134 GB together, or 7 GB on each of 20 servers.

## Core entities

The total is what we rank. The boxes are how old views leave it.

- **View**: a video and a time.
- **Box**: the views of each video in one minute, hour or day.
- **Total**: the views of a video in one window.
- **Top list**: a window, the time it was made, and 100 videos with their totals.

## API design

![The list of the hour counts until 15:06 and the list of the day until 15:00](visuals/top-api.json)

One call is enough. Its answer says until when it counts, as the lists don't move at the same pace.

- **`GET /v1/top`** takes a window and K.
- **No pages**: 100 videos are about 10 KB.

> **More detail.**
>
> ```text
> GET /v1/top?window=hour&k=3
>   200 { "until": "2027-05-08T15:06Z",
>         "videos": [ { "title": "Night train", "views": 850000 },
>                     { "title": "Paper rocket", "views": 820000 },
>                     { "title": "One-pan ramen", "views": 810000 } ] }
>   400 when k is over 100
> ```
>
> Views don't come through this API. The video player already writes them to a log.

## High-level design

### Give each video one counter

![Every view of Penguin race goes through the log to counter 1](visuals/top-count.json)

Views go into a log that is split by video, and 20 counters read it. So one counter has all the views of a video.

- **The load** is 5,000 views a second for each counter, and 15,000 at the peak.
- **Crashes and repeats** are handled as in the [ad click counter](wiki:design-ad-click-counter#what-if-a-counter-crashes).

> **More detail.**
>
> - The counter is picked by a hash of the video's id, so popular videos spread out. See [sharding](wiki:sharding#hash-based-sharding).
> - A counter closes a minute 30 seconds after its end. A view that comes even later counts in the minute that is open. Nobody is billed for it, so that is fine here.

### Slide the window

![The total goes from 900k to 910k and then 700k as one minute comes in and one goes out](visuals/top-slide.json)

Keep a total for each video, and a box of counts for each minute. Every minute, add the new box and subtract the one that got too old.

- **All time** is easy: nothing ever leaves.
- **The cost**: every box is kept until it leaves.

> **More detail.**
>
> - This is a hopping window, one of [four ways to cut time](wiki:event-time-and-windows#four-ways-to-cut-time).
> - A box of a minute has about 100,000 videos on each counter. Moving the window touches two boxes. Adding up all sixty would be 30 times the work.
> - A total that reaches 0 is deleted.
> - Without boxes you could only empty the count at every full hour. At 15:01 the list would show one minute.

### Keep the best K

![The heap turns away 90k with one look and lets 810k in](visuals/top-heap.json)

Sorting 2 million totals to find 100 is a waste. A heap of K entries has its smallest on top, so most videos are turned away with one look.

- **Small**: 100 entries, however many videos there are.
- **A sorted list of all videos** works too, but nearly all of its sorting is for nothing.

### Merge once, read often

![Each counter sends its top 3, the merger keeps the best 3 and saves the list](visuals/top-merge.json)

Each counter sends its top 100, and the best 100 of those 2,000 are the answer. It waits in a [cache](wiki:caching-basics) for the readers.

- **Why it's right**: a video in the overall top 100 has at most 99 above it, on its own counter too.
- **Why all 100**: one counter may hold every winner, as counter 1 does.

> **More detail.**
>
> - The four lists are 40 KB together, so each app server can keep them in its own memory for a few seconds.
> - Don't let the saved list expire. If the merger is late, readers see an older list, and `until` says so.
> - If the merger dies, another one starts and asks the counters again.

## Deep dives

### How do you remember a whole month?

![A month in minutes takes 1,400 GB and a month in days 144 GB](visuals/top-boxes.json)

Use bigger boxes for longer windows: 60 minutes, 24 hours and 30 days. That is 114 boxes in place of 43,200.

- **On disk**: a box is only read again when it leaves. Totals stay in memory.
- **The cost**: the day's list moves once an hour, and the month's once a day.

> **More detail.**
>
> - Bigger boxes are free. At 15:00, the total of the last hour is the box from 14:00 to 15:00.
> - The boxes take 161 GB, or 8 GB on each counter, at 16 bytes for a video and its count.
> - If the day has to move every minute, keep 1,440 boxes of a minute for it. That is 46 GB in place of 15, and each counter reads 15 million totals a minute.

### What if a top video falls?

![A heap kept from 15:05 misses One-pan ramen, and a new heap finds it](visuals/top-fall.json)

A heap only knows the videos inside it. When one falls, the next best is outside and forgotten. So build a new heap whenever the window moves.

- **The cost**: 2 million totals to read each minute, in well under a second.
- **All time** can keep its heap, as its counts only go up.

> **More detail.**
>
> - For all time, a video can only enter with a new view, and then you look at it anyway.
> - Keeping 200 for a top 100 makes the mistake rare, and doesn't rule it out.
> - Checking only the videos that changed isn't enough. One that stood still may now belong in the list.

### What if one video is too busy for its counter?

![With views on both counters, the merge gives One-pan ramen instead of Night train](visuals/top-spread.json)

Spread its views over several counters and the merge breaks: a winner that is second everywhere is sent by nobody.

- **Add up first, pick second**: helpers count the views, and one counter adds their numbers.
- **The cost**: one more step, so do it for busy videos only.

> **More detail.**
>
> - Say a live match brings 60,000 views a second. Each helper sends one number a minute, so the counter gets a handful of numbers.
> - How to spot a busy video and spread it is in the [ad click counter](wiki:design-ad-click-counter#what-if-one-ad-gets-most-of-the-clicks).
> - Sending the top 200 of each counter does not repair the merge. A video can be number 201 everywhere.

### Can you do it with less memory?

![Night train is read right at 850k, and Kite storm reads 130k instead of 90k](visuals/top-sketch.json)

Yes, if counts may be a little too high. A count-min sketch is a small table that all videos share: 6 MB for the last hour, against 1.6 GB of exact totals.

- **The error**: at most 3,300 views too many, 99 times in 100. A top video has 800,000.
- **It has no names**, so keep a heap beside it.
- **Offer it** for a "trending" row, and never where money depends on the count.

> **More detail.**
>
> - Our sketch has 5 rows of 300,000 boxes. More boxes make the error smaller, and more rows make a bad surprise rarer.
> - The error grows with all the views in the window, here 360 million. A video with 500 views is lost in the noise.
> - Two sketches of the same shape can be added or subtracted box by box. So the window can slide, and spread views can be merged.
> - A video that falls is worse here, as there are no totals to read again. Keep 1,000 in the heap for a top 100.
> - Redis has a count-min sketch, and a ready-made Top-K type that also gives estimates.

### The whole design

![The final design: views, log, counters and merger make the lists that readers get from memory](visuals/top-design.json)

Counting and reading only meet at the saved lists.

> **More detail.**
>
> - **What to say in order**: one counter for each video, boxes that come and go, a heap of K, a merge, a saved list. Then bigger boxes for longer windows.
> - **Expect a follow-up on countries**: keep a total for each video and country, and a heap for each country.
> - **Expect a follow-up on any dates**: keep the boxes of a day for good, add up the days asked for, and warn that it is slower.
