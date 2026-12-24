+++
title = "Design a hotel reservation service"
topics = ["Case studies"]
order = 7
+++

![Rooms left at Hotel Alba for two kinds of room and five nights, and the three nights Ines wants](visuals/hotel-stay.json)

A hotel chain sells its rooms on its own website. Few people book in any one second, so speed is easy. The hard part is that a stay is several nights, and all of them have to be right.

## Functional requirements

![Four features to offer and three to leave out](visuals/hotel-scope.json)

A guest picks a hotel, a kind of room and dates. The room number comes later, at the front desk.

- **See what is free**: the kinds of room with space every night, and the price.
- **Book a stay**: all of its nights, or none.
- **Ask about overbooking**: may a hotel sell more rooms than it has?

> **More detail.**
>
> - This page answers: yes, by a number the hotel sets for each night.
> - Other good questions: does the guest pay now or at the hotel? Do bookings also come from travel sites?
> - A change of dates is a new booking and a cancellation in one transaction, so the guest never ends up with neither.

## Non-functional requirements

![Less than one booking a second, 6 at the peak, and 3,100 looks a second](visuals/hotel-load.json)

These numbers are small, and one database server can hold them. Say so early, and spend your time on being exact.

- **Exact**: never one booking more than the hotel allows, on any night.
- **Looks may be a few seconds old**. Bookings may not.
- **Size**: 1,200 hotels, 144,000 rooms, and a year of nights to sell.

> **More detail.**
>
> - 144,000 rooms, three quarters full, two nights a stay: 54,000 bookings a day, or 0.6 a second. See [estimation](wiki:back-of-the-envelope).
> - Looks are an assumption: one visitor in 50 books, and each opens 10 pages. That makes 500 looks for each booking.
> - 8 kinds of room in each hotel for 365 nights are 3.5 million counts. At 100 bytes each, that is 350 MB.
> - Bookings choose consistency. See the [CAP theorem](wiki:cap-theorem#different-choices-for-different-features).

## Core entities

![Numbers given at booking leave Ines without a room; numbers given at the desk fit all three guests](visuals/hotel-number.json)

Sell a kind of room, and give out the number on arrival. The stock is then a plain count for each hotel, kind and night.

- **Kind of room**: garden double or attic single.
- **Night**: one row for each hotel, kind and date, with rooms left, price and version.
- **Booking**: who, which kind, which dates, the price and its state.
- **Room**: its number. Only the front desk uses it.

> **More detail.**
>
> - Why a count is enough: if no night has more stays than rooms, whoever arrives finds a room that is free until they leave. Nobody has to move.
> - The key of a night is the hotel, the kind and the date, in that order, so a stay is [a few rows side by side](wiki:database-indexing#composite-indexes).
> - A nightly job adds the rows of one more day, a year ahead.

## API design

![One call shows the free kinds; the other books, and answers 201 with a number or 409 with the full night](visuals/hotel-api.json)

The app never sends a price, because the server decides it.

- **`GET /v1/rooms`** takes a hotel and dates, and lists the kinds that are free.
- **`POST /v1/bookings`** takes the stay, and a key that marks this one booking.
- **`409 Conflict`**: a night has filled up. The answer names it.

> **More detail.**
>
> ```text
> GET /v1/rooms?hotel=alba&from=2027-03-04&to=2027-03-07
>   200 { "rooms": [{ "kind": "garden-double", "left": 1, "total": 390 }] }
>
> POST /v1/bookings        Idempotency-Key: e41c...
>   { "hotel": "alba", "kind": "garden-double", "from": "2027-03-04", "to": "2027-03-07" }
>   201 { "booking": 61502, "total": 390 }
>   409 { "full": ["2027-03-05"] }
>
> POST /v1/bookings/61502/cancel
>   200 { "state": "cancelled" }
> ```
>
> - `to` is the day the guest leaves, and no night of the stay. So read `night >= from AND night < to`.
> - If the total has changed since the page was shown, tell the guest before you book.

## High-level design

### See what is free

![Three nights have 5, 1 and 3 rooms left, so the stay has 1, and the prices add up to 390 euros](visuals/hotel-look.json)

One full night in the middle ends the whole stay, however empty the others are.

### Book every night, or none

![Paula's Thursday is taken, her Friday is full, and Thursday is given back](visuals/hotel-book.json)

The nights and the booking change in one database **transaction**: all of it happens, or nothing does. So keep both tables in one database.

- **Check that every night's row changed**. If one didn't, undo them all.
- **A cancellation** adds one back to every night, also in one transaction.
- **Payment stays outside**: hold the nights a few minutes, as [a seat is held](wiki:design-ticket-booking#hold-first-pay-after).

> **More detail.**
>
> - A cancellation first moves the booking from `booked` to `cancelled`, and adds the nights back only if that changed a row. Sent twice, it still gives back once.
> - Two services with a database each would need a [saga](wiki:sharding#maintaining-consistency) to undo half a booking: a lot of work for 6 bookings a second.

## Deep dives

### How do you stop two guests taking the last room?

![Ines and Viktor both read version 7; Ines writes first, so Viktor's write finds version 8 and changes nothing](visuals/hotel-last.json)

Put a **version** on each night and raise it with every change. A write names the version it read, so a decision based on old numbers never gets in.

- **After a clash**: undo, read again, and book if there is still room.
- **Take the nights in date order**, or two stays can block each other.
- **The catch**: any change to a night makes others try again, even with rooms left.

> **More detail.**
>
> ```sql
> UPDATE nights SET rooms_left = 0, version = 8
> WHERE hotel = 'alba' AND kind = 'garden-double'
>   AND night = '2027-03-05' AND version = 7;
> -- 1 row changed: next night. 0 rows: roll back and read again.
> ```
>
> - Viktor stays Friday and Saturday, so Friday is the first night that both need.
> - This is how Postgres behaves at its default level, Read Committed: the second `UPDATE` waits for the first commit, then checks its `WHERE` on the new row.
> - At Repeatable Read, the second one gets an error in place of 0 rows. Run the whole transaction again there too.

### A version, a lock or a rule?

![A version makes the second guest's server try again, a lock makes it wait, and a rule gives it an error](visuals/hotel-ways.json)

Take the version here. A kind of room gets about 6 bookings a day, spread over a year of nights, so two rarely meet.

- **It covers the price too**, which is in the same row.
- **A lock wins in a rush**: 10 guests at once take 10 turns. With versions, up to 55 tries.
- **Keep the rule in any case**, to catch a mistake in later code.

> **More detail.**
>
> - A version is called **optimistic** locking, and a lock taken first is **pessimistic**.
> - The lock is `SELECT ... FOR UPDATE`. It lasts until the transaction ends, and people who only look don't wait for it.
> - The rule is `CHECK (rooms_left >= 0)`. It only helps if the statement subtracts. Two servers that both write "0 left" break no rule.
> - If the count is all you check, one statement is simpler: subtract where enough is left, as in [local delivery](wiki:design-local-delivery#how-do-you-stop-two-people-buying-the-last-one).
> - 55 is 10 + 9 + 8 and so on: in the worst case, one guest gets through in each round.

### What if Ines presses Book twice?

![Two requests carry one key; the second write waits, fails on the key, and returns the first booking](visuals/hotel-twice.json)

A version doesn't help: she would get two rooms if two are free. Make an [idempotency key](wiki:api-design#methods-and-idempotency) when the review page opens, and let the database refuse it the second time.

- **Not on the press**, or each press would have its own key.
- **Write the booking first**, so the second request stops before it takes a night.
- **Greying out the button** helps, but a lost signal still sends twice.

> **More detail.**
>
> - The key has a `UNIQUE` rule in the bookings table. In Postgres, a second insert waits until the first one commits, then fails.
> - The same key with other dates is a mistake in the app. Answer with an error, as Stripe does.
> - Give the payment company a key for this booking too. Stripe keeps keys for at least 24 hours, and Adyen for at least 7 days.

### How many rooms should you sell?

![With 24 rooms, selling 25 fails on 12% of full nights, 26 on 37% and 27 on 63%](visuals/hotel-over.json)

Some guests never come, so hotels sell a few rooms too many. If 8% stay away, 2 rooms in 24 are empty on average. Yet 2 extra go wrong on 37% of full nights.

- **Sell 25**, and somebody has no room on 1 full night in 8.
- **Compare two costs**: an empty room, and a guest you pay for in another hotel.
- **No code changes**: that night's count starts at 25.

> **More detail.**
>
> - The 8% is an assumption, and so is that each guest decides alone. A cancelled flight keeps a whole group away.
> - With one guest too many, the desk first offers a free room of a better kind.

### What if it grows a hundred times?

![Split by night, Ines's stay needs three databases; split by hotel, it needs one](visuals/hotel-split.json)

With 120,000 hotels, looks hurt first: about 310,000 a second at the peak, against 625 bookings. Put a [cache](wiki:caching-basics) in front of the looks, then split the data by hotel.

- **An old count is harmless**: the booking reads the real one.
- **The catch**: one hotel's busy night is still one row on one machine.

> **More detail.**
>
> - The nights grow to 350 million rows, or 35 GB, which still fits in one server's memory. Past stays move to cheaper storage.
> - One guest's bookings now sit on many machines. Keep a second copy, [split by guest](wiki:sharding#choosing-a-shard-key).

### The whole design

![The final design: looks read a copy, and bookings from the web and the desk go to the main database](visuals/hotel-design.json)

One main database does the exact work. A copy serves the looks and can take over if the main one fails.

> **More detail.**
>
> - **What to say in order**: a kind of room, a count for each night, one transaction for a stay, a version for the clash, a key for the double press.
> - **A copy can run a moment behind.** If it takes over then, the last bookings are gone, so let the main database wait for the copy before it confirms a booking.
> - **Expect a follow-up on travel sites** that sell the same rooms: give each its own share of the nights, or let them all use this one count.
