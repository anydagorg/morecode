+++
title = "Design a ride hailing service"
topics = ["Case studies"]
order = 15
+++

![Clara asks at 22:40:00, Sana doesn't answer for 10 seconds, Viktor says yes, and he is there at 22:44:15](visuals/ride-minute.json)

Uber and Lyft find you a driver who is near and free. Two things make it hard: millions of cars that keep moving, and drivers who may not answer.

## Functional requirements

![Four features to build and four to leave out](visuals/ride-scope.json)

Riders see a price and ask for a car. The service finds a near driver, and the driver decides.

- **The driver may refuse**, or not even look. The design has to expect that.
- **An honest no**: if nobody accepts within a minute, say so.
- **Ask about shared rides**: several riders in one car is another problem.

> **More detail.**
>
> - More questions: may a rider cancel? Are there several kinds of car?
> - This page answers: yes, until the car arrives, and one kind only.

## Non-functional requirements

![500,000 positions a second against 1,000 ride requests, and 50,000 for one memory node](visuals/ride-load.json)

For each ride request, 500 positions arrive, and nobody minds losing one. A ride must never get lost.

- **Exact where it counts**: one driver never gets two rides.
- **Fast**: a driver, or a clear no, within a minute.
- **Fresh enough**: a position may be 4 seconds old.
- **Safe**: a ride that was asked for survives a crash.

> **More detail.**
>
> - 20M rides a day are 231 a second on average. We assume four times that in the evening, so about 1,000. See [estimation](wiki:back-of-the-envelope).
> - 2M drivers and 50,000 writes a second for one node are assumptions too. Measure your own store.
> - Giving out a ride chooses consistency, and the map chooses availability. See the [CAP theorem](wiki:cap-theorem#different-choices-for-different-features).

## Core entities

![Position and offer live for seconds, in memory; quote and ride live longer, in a database](visuals/ride-lives.json)

Ask how long each thing matters, and you know where to keep it. A position is old after 4 seconds, and a ride is needed for years.

- **Position**: one driver, one place, one time.
- **Quote**: a price for one trip, good for 5 minutes.
- **Ride**: who, from where to where, and its state.
- **Offer**: one ride, shown to one driver, for 10 seconds.

> **More detail.**
>
> - The states of a ride: `searching`, `offered`, `accepted`, `driving`, `done`. It can also end as `cancelled` or `no_driver`.
> - During a trip, positions matter for longer, as they show the route that was driven. Copy those to cheap storage.

## API design

![A quote, a ride and an answer to an offer, each with what it sends and gets back](visuals/ride-api.json)

The rider's app sends the number of a quote and never a price, because a phone can be made to send any price.

- **`POST /v1/rides`** answers at once with `202`: accepted, and still searching.
- **`PUT /v1/offers/{id}`** carries a driver's yes or no. A late yes gets a `409`.
- **Positions and offers** use a connection that the driver's app [keeps open](wiki:networking#sse-websockets-and-webrtc).

> **More detail.**
>
> ```text
> POST /v1/quotes   { "from": [41.15, -8.61], "to": [41.24, -8.67] }
>   201 { "quote": "q51", "price": "7.40", "ends_at": "22:44:30" }
>
> POST /v1/rides    { "quote": "q51" }
>   202 { "ride": 77, "state": "searching" }
>
> PUT /v1/offers/2  { "answer": "yes" }
>   200 { "ride": 77, "pick_up": [41.15, -8.61] }
>   409 when the offer has moved on
> ```
>
> - The server takes the driver from the login. Otherwise anyone could answer for Viktor.
> - A push notification is only the backup. Apple and Google don't promise that one arrives within 10 seconds.

## High-level design

### Follow the drivers

![Sana drives through four cells, and the store keeps one row for her](visuals/ride-cells.json)

Cut the map into cells, and store for each free driver the cell they are in. A moving car then costs one small write, and the old position is gone.

- **Only free drivers** are on this map. A driver who says yes leaves it.
- **The cells** do the job of a [geospatial index](wiki:database-indexing#geospatial-indexes).

> **More detail.**
>
> ```text
> GEOADD free:porto -8.61 41.15 sana
> GEOSEARCH free:porto FROMLONLAT -8.62 41.15 BYRADIUS 2 km ASC COUNT 10
> ```
>
> - Redis does this for you. It turns longitude and latitude into one number, keeps the numbers sorted, and picks the size of the cells for each search.
> - One entry in such a set can't expire by itself. Keep the time of each driver's last message too, and skip anyone silent for 30 seconds.

### Find who is near

![The search reads Clara's cell and eight around it, finds three drivers and sorts them by driving time](visuals/ride-near.json)

The cells give a few candidates fast, and the driving time puts them in order. [Local delivery](wiki:design-local-delivery#how-do-you-find-the-shops-near-enough) shows why a straight line isn't enough.

- **Start small**: 2 km in a city, and wider only if nobody is there.
- **The result is a list**, as the first driver may not want the ride.

### Offer the ride

![Sana doesn't answer for 10 seconds, the offer moves on to Viktor, and he says yes](visuals/ride-offer.json)

One driver at a time sees the ride. That is fair to drivers, and it costs time: six silent ones use up Clara's minute.

- **Ten seconds** is a choice. Shorter hurries drivers, longer makes riders wait.
- **The other way**: offer it to three at once. Faster, but two may say yes for nothing.

> **More detail.**
>
> - Sana finds her phone at 22:40:12 and taps yes. The ride is at offer 2 by then, so she is told that it is gone.
>
> ```sql
> UPDATE rides SET driver_id = 31, state = 'accepted'
> WHERE id = 77 AND offer = 2 AND state = 'offered';
> -- 1 row changed: the ride is Viktor's. 0 rows: too late.
> ```
>
> - Clara's app now gets Viktor's positions, over a connection of its own.

## Deep dives

### Where do you keep positions that change every 4 seconds?

![A database writes 500,000 rows a second, batches are 30 seconds old, and memory replaces the old position](visuals/ride-store.json)

In memory. A database works hard to keep every write, and here each one is replaced 4 seconds later.

- **What you risk**: a crash empties the map.
- **Why that is fine**: every phone sends again within seconds, and the map is back.
- **What must not live here**: rides. They go to the database at each step.

> **More detail.**
>
> - A copy of each node takes over after a crash. Redis copies a moment later, so a few positions are old until the next message.
> - Batches are a good answer for data you keep, such as the route of a trip.

### How do you stop two riders getting the same driver?

![Two matchers want Sana; the first one holds her for 10 seconds and the second goes on to Bruno](visuals/ride-hold.json)

Many servers, the matchers, look for drivers at once. Before an offer, a matcher puts a **hold** on the driver: an entry that exists only once and ends by itself.

- **One command** checks and writes, so two matchers can't both succeed.
- **It ends after 10 seconds**, even when the matcher that made it is gone.
- **The last guard** is a rule in the database: one open ride for each driver.

> **More detail.**
>
> ```text
> SET hold:sana ride-77 NX EX 10
>   OK, or nothing when somebody has her
> ```
>
> ```sql
> CREATE UNIQUE INDEX one_ride ON rides (driver_id)
> WHERE state IN ('accepted', 'driving');
> ```
>
> - `NX` writes only if the key isn't there, and `EX 10` removes it after 10 seconds.
> - When a node fails, its copy may not know the last holds. Then Sana can see two offers. If she says yes to both, the index refuses the second.
> - After a quick no, remove the hold only if it is still yours: compare the ride number first, in one step.

### What if a matcher crashes during an offer?

![Matcher A crashes after offering the ride to Sana, and a note in the queue lets matcher B go on](visuals/ride-timer.json)

Never keep the 10 seconds in a server's memory. Put a note in a queue that hands it out later, to any matcher.

- **Note first, offer second**: a crash between the two leaves nothing stuck.
- **The note only asks.** The ride's row says what is true.
- **A note that comes twice** does no harm, for the same reason.

> **More detail.**
>
> - Amazon SQS can hold back a single message for up to 15 minutes, in standard queues only. Those may deliver a message twice.
> - A workflow engine such as Temporal stores the timers and the steps for you. The cost is one more system to run.
> - Every minute, a small job looks for rides that have been searching for too long.

### How do you split 500,000 positions a second?

![Split by driver, a search asks 20 nodes; split by city, it asks one](visuals/ride-split.json)

By city, over 20 nodes. A search is always about one place, so it finds everything on one node.

- **Uneven, but it fits**: our biggest city has 100,000 drivers, or 25,000 positions a second.
- **Send less**: a parked car can send every 20 seconds. If half are parked, 300,000 remain.
- **The catch**: at the edge of a city, a search asks two nodes.

> **More detail.**
>
> - 2M positions at 100 bytes are only 200 MB. We split because of the writes.
> - If one city outgrows its node, cut it into districts. See [hot spots](wiki:sharding#hot-spots-and-the-celebrity-problem).
> - A driver who crosses into the next city is written there and removed here. If the removal gets lost, 30 silent seconds hide the old entry.
> - Give each city its own queue as well, so a busy night in Madrid doesn't slow down Porto.

### The whole design

![The final design: positions flow into memory, and rides go through a queue to the matchers and a database](visuals/ride-design.json)

Positions pour into memory and are soon forgotten. Rides go through a queue, and each step is written down.

> **More detail.**
>
> - **What to say in order**: positions in memory by cell, a list by driving time, one offer at a time, a hold on the driver, a note for the timer, nodes by city.
> - **Expect a follow-up on a concert**: 5,000 people ask in one place. The queue keeps the requests, and a higher price brings more drivers.
> - **Expect a follow-up on better matches**: collect requests for two seconds and match them together. The cars drive less, and riders hear a little later.
