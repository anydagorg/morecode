+++
title = "Design a ticket booking service"
topics = ["Case studies"]
order = 6
+++

![Seat B14 is held for Ines at 10:04, free again at 10:14, and sold to Jonas at 10:17](visuals/ticket-hall.json)

Services like Ticketmaster sell numbered seats for a show. Paying takes minutes, and all that time the seat must be kept for one person. In a big sale, everyone also comes at once.

## Functional requirements

![Three features to build and four to leave out](visuals/ticket-scope.json)

Visitors find a show, see its free seats and buy some. Keep most of your time for the buying.

- **A hold**: a chosen seat is yours for ten minutes.
- **Up to four seats at once**: all of them, or none.
- **Ask about standing shows**: with no numbered seats, a count is enough.

> **More detail.**
>
> - For a count, one statement that lowers it if enough is left will do, as in [local delivery](wiki:design-local-delivery#how-do-you-stop-two-people-buying-the-last-one).
> 
## Non-functional requirements

![80,000 people for 4,000 seats and about 2,000 buyers](visuals/ticket-load.json)

Design for the minute a big sale opens, when nearly everyone will go home without a seat.

- **Never sold twice**: one seat, one ticket.
- **Never stuck**: a seat nobody pays for comes back by itself.
- **Fair**: a fast connection must not decide who gets in.
- **Fresh enough**: the map of the hall may be a few seconds old.

> **More detail.**
>
> - 80,000 people and two seats a buyer are assumptions. Say yours out loud.
> - Holding and selling choose consistency. Search and the map choose availability. See the [CAP theorem](wiki:cap-theorem#different-choices-for-different-features).
> - Storage is small. If we sell 200,000 shows a year with 2,000 seats each, that is 400 million rows, or 40 GB at 100 bytes a row.

## Core entities

Every seat of every show gets its own row before the sale starts, so two people who want one seat meet at one row.

- **Show**: name, hall, day and the time its sale opens.
- **Seat**: one place at one show. Free, held or sold, and until when.
- **Booking**: who, which seats, the price and the payment.

> **More detail.**
>
> - The key of a seat row is the show and the place together, such as show 88 and `B14`. Reading one hall is [one short scan](wiki:database-indexing#composite-indexes).

## API design

![One call returns the map, one holds B14 until 10:24, and one pays](visuals/ticket-api.json)

Holding and paying are two calls. In between, the visitor has a hold, `h7`, and time to find a card.

- **`GET /shows/{id}/seats`** returns every seat: free, held or sold.
- **`POST /holds`** takes the seats, or answers `409 Conflict` if one is gone.
- **`POST /holds/{id}/pay`** sells them, if the hold is still good.

> **More detail.**
>
> ```text
> POST /v1/holds
>   { "show": 88, "seats": ["B14"] }
>   201 { "hold": "h7", "until": "10:24" }
>   409 { "gone": ["B14"] }
>
> POST /v1/holds/h7/pay    { "payment": "p5" }
>   200 { "status": "sold" }
>   409 { "status": "hold ended" }
> ```
>
> - Search is `GET /v1/shows?q=paper+moons&from=2027-06-01`, a page at a time.
> - The card number goes from the app straight to the payment service. We only see `p5`.
> - A repeated `pay` finds the seat sold to the same hold, and gives the same answer. For the general case, see [the double press](wiki:design-hotel-reservation#what-if-ines-presses-book-twice).

## High-level design

### Find a show

![Three words lead to three lists of shows, and only show 88 is in all of them](visuals/ticket-search.json)

A normal index can't find a word in the middle of a name. Use an [inverted index](wiki:database-indexing#inverted-indexes), which goes from each word to its shows.

- **Start in the database**: Postgres has a text index, and 200,000 shows are few.
- **A search engine later**, for typing mistakes. It is a second copy to keep up to date.

> **More detail.**
>
> - Feed the search engine, such as Elasticsearch, from the database's own list of changes, so no show is forgotten.

### Hold first, pay after

![With no hold one buyer pays too late, with an open lock one gets no answer, with a hold one hears no at once](visuals/ticket-ways.json)

Give the seat to one person **before** the payment starts. The hold is a name and an end time on the seat, so nothing stays open while they type.

> **More detail.**
>
> - The open lock is `SELECT … FOR UPDATE`, kept until the transaction ends. That is right for a few milliseconds, and wrong for minutes.

### Buy a seat

![Jonas holds B14, his money is blocked, the seat is sold, and then the money is taken](visuals/ticket-buy.json)

A card payment has two halves: **block** the money, then **take** it. Sell the seat between the two, so nobody pays for a seat they didn't get.

- **The sale is one step**: "sold, if this hold still has it".
- **After a crash**: the row says sold and unpaid, and a job takes the money later.

> **More detail.**
>
> - Stripe calls the halves authorization and capture. Between them, an online card payment usually has up to 7 days.
> - Some ways to pay, such as iDEAL, can't block money. Take it first there, and pay it back if the sale fails.
> - Jonas may close the app right after paying. So the payment service also calls our server, with a **webhook**. Stripe repeats a failed call for up to three days, and can send one twice.

## Deep dives

### How does a held seat come back by itself?

![Ines's hold ends at 10:14, nothing runs, and Jonas's next tap takes the seat](visuals/ticket-hold.json)

Write the end time into the row, and compare it with the clock each time someone wants the seat. A hold that is over counts as no hold.

- **No job has to be on time.** A late one would keep free seats off sale.
- **The map checks too**: it shows a seat with an old hold as free.

> **More detail.**
>
> ```sql
> UPDATE seats
> SET state = 'held', hold = 'h7', until = now() + interval '10 minutes'
> WHERE show = 88 AND place = 'B14'
>   AND (state = 'free' OR (state = 'held' AND until <= now()));
> -- 1 row changed: it is yours. 0 rows: someone has it.
> ```
>
> - If two people tap together, Postgres makes the second wait, then checks the `WHERE` again on the new row.
> - Take four seats in one transaction, always in the same order. If fewer than four rows changed, roll back.
> - The timer on Ines's phone is only a help. The database's clock decides.

### Where do you keep the hold?

![A hold in the seat's row has one place, and a key in Redis ends by itself but adds a second place](visuals/ticket-where.json)

In the seat's own row. The sale checks that row anyway, and a waiting room keeps the holds to a few dozen a second at most.

- **Pick Redis** when there are too many holds for one database.
- **Even then, check at the sale**: the database must refuse a seat that is already sold.

> **More detail.**
>
> - In Redis: `SET hold:88:B14 h6 NX EX 600`. `NX` writes only a new key, and `EX 600` ends it after 600 seconds.
> - Redis copies to its replicas a moment later. If the main node dies, a fresh hold can be lost and given to a second person. The database still sells the seat once.
> - Don't build on the `expired` event of Redis. It comes when the key is removed, which can be later than its end.

### What if the payment arrives after the hold?

![Ines's bank approves at 10:15, the seat is Jonas's since 10:14, and her money is let go](visuals/ticket-late.json)

It will happen, because a bank can take minutes to ask its customer. Let the seat's row decide. Jonas has it now, so Ines's money is let go.

- **If nobody had taken the seat**, the row would still have her hold, and she would get it.

> **More detail.**
>
> ```sql
> UPDATE seats SET state = 'sold'
> WHERE show = 88 AND place = 'B14' AND state = 'held' AND hold = 'h6';
> -- 0 rows, and not already sold to h6: cancel the payment.
> ```
>
> - The end time is left out on purpose: only a new hold can take the seat from her.
> > - Cancelling a blocked payment costs nothing at Stripe. After the money was taken it is a refund, and Stripe keeps its fee.

### What if 80,000 people come for 4,000 seats?

![Groups of 500 enter every five minutes, and Jonas, number 730, enters at 10:05](visuals/ticket-room.json)

Let them wait **before** the sale, and open the door to 500 at a time. The servers behind it never see the flood.

- **A draw at 10:00** for all who are early. Later ones go to the end.
- **The door is one number.** If yours is lower or equal, you may enter.
- **Tell people where they stand**: number 31,000 should know that a seat is unlikely.
- **The cost**: the hall sells out later than it could.

> **More detail.**
>
> - We assume that half of each group buys two seats: 500 seats a group, so 8 groups. Watch the free seats, and move the door faster or slower.
> - 80,000 pages asking every 10 seconds make 8,000 requests a second. All get the same answer, so a [CDN](wiki:networking#cdns-and-regionalization) can give it.
> - The server signs each number and each pass, and checks the pass at every hold.
> - Give one number to each account. Against bots, add a [rate limit](wiki:design-rate-limiter) and a check before the draw.
> - A pass lasts 15 minutes, so at most three groups are inside: 1,500 people.

### How fresh is the seat map?

![Jonas's map still shows C7 as free, the database refuses, and the map catches up](visuals/ticket-map.json)

Up to 3 seconds old, and never trusted. One copy serves everyone inside, so the database is read once a second instead of 750 times.

- **The cost**: now and then a tap gets "just taken". Offer the seats beside it.
- **Fresher**: push each change with [server-sent events](wiki:networking#sse-websockets-and-webrtc), at one open connection a person.

> **More detail.**
>
> - 1,500 people who ask every 2 seconds make 750 requests a second. At one byte a seat, a map of 4,000 seats is 4 KB.
> - Server-sent events go one way, from the server to the app, which is all a map needs. Something then has to notice when a hold ends.

### The whole design

![The final design: search for everyone, a waiting room before booking, one database for the seats](visuals/ticket-design.json)

The waiting room keeps the rest simple: one database for the holds, and one small copy for the map.

> **More detail.**
>
> - **What to say in order**: a hold with an end time; block the money, sell, take it; a waiting room; a map that may be old.
> - **Expect a follow-up on many big sales at once**: split the seats [by show](wiki:sharding#choosing-a-shard-key). A hold touches one show only, so it stays in one database.
> - **If the seats' database goes down**, stop the door. Everyone keeps their number while a copy that has every sale takes over.
