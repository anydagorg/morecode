+++
title = "Design a URL shortener"
topics = ["Case studies"]
order = 1
+++

![A link of 57 characters in five pieces, and the 19 characters that stand for it](visuals/short-link.json)

Bitly and TinyURL do one small job: swap a long link for a short one that leads to the same page. The job is simple, so the interview is about scale. Links are made once and clicked all day.

## Functional requirements

![Four features to offer and three to leave out](visuals/short-scope.json)

Two features make the product: shorten a link, and open it. Agree on those first, then offer the optional ones.

- **A chosen ending**: `snip.example/night-opening` in place of a random code.
- **An end date**: after it, the link stops working.
- **Ask about statistics**: counting clicks changes the design, so settle early whether it is in.

> **More detail.**
>
> - Good questions to ask: can a link be edited later? How long does it live? May two people shorten the same page and get two codes?
> - This page answers: no edits, five years unless an end date is set, and yes. Two codes let each person set their own end date.

## Non-functional requirements

![12 new links a second against 12,000 clicks, and 120,000 at the peak](visuals/short-load.json)

One number shapes this design: each new link is clicked about a thousand times. Reading has to be cheap, and writing hardly matters.

- **Unique**: one code leads to one page, always.
- **Fast**: the redirect adds less than 100 ms to a click.
- **Available**: 99.99% of the time. A dead link on a printed poster can't be fixed.
- **Room to grow**: 5 years of links, about 1.8 billion.

> **More detail.**
>
> - 1M links a day for 5 years is 1.8 billion rows. At about 500 bytes each, that is 0.9 TB, which one database server holds. See [estimation](wiki:back-of-the-envelope).
> - Availability wins over consistency here: a new link that takes a second to work everywhere is fine. See the [CAP theorem](wiki:cap-theorem).
> - 99.99% allows about 53 minutes of downtime a year.

## Core entities

Two things are enough to start, and one of them does nearly all the work.

- **Link**: a code, the long link it stands for, and an end date if it has one.
- **User**: who made it. Only needed if people can manage their links.

> **More detail.**
>
> The code is the primary key, so the database refuses a second row with the same one, and finds a row by its code without a scan. See [Database indexing](wiki:database-indexing).

## API design

![POST turns a long link into a code, and GET turns the code back into the link](visuals/short-api.json)

There is one call for each feature. The second one is the short link itself, so a browser makes it and no app is involved.

- **`POST /v1/links`** makes a link and returns its code.
- **`GET /{code}`** answers with a redirect, a reply that says "go to this address".
- **`404` or `410`**: the code never existed, or its link has ended.

> **More detail.**
>
> ```text
> POST /v1/links
>   { "target": "https://museum.example/...", "alias": "night-opening", "ends_at": "2027-01-31T18:00Z" }
>   201 { "code": "night-opening", "url": "https://snip.example/night-opening" }
>   409 when the alias is taken
>
> GET /15G4DT
>   302, Location: https://museum.example/...
> ```
>
> - `alias` and `ends_at` are optional.
> - A `POST` that is sent twice makes two codes for one page, which harms nobody. See [idempotency](wiki:api-design#methods-and-idempotency) for calls where it would.

## High-level design

### Make a short link

![Nadia's link gets a number, a code and a row, and only then an answer](visuals/short-create.json)

A server and a database are enough for this feature. The order counts: store the pair first, then hand out the code.

- **The next number** is a counter that only goes up. The first deep dive explains why.
- **A chosen ending** skips the counter and is stored as the code, if it is free.

### Open a short link

![Omar's phone sends the code and gets the museum's address back](visuals/short-click.json)

This is the path that runs 12,000 times a second. It does one lookup and sends a tiny answer, which is why it can be made very fast.

### 301 or 302

![With 301 the second click skips the shortener; with 302 every click passes through it](visuals/short-redirect.json)

Both codes redirect. Pick `302` when you want to count clicks or be able to end a link, and say what it costs: every click reaches your servers.

> **More detail.**
>
> - HTTP lets a browser store a `301` unless you say otherwise, and a `302` only if you ask for it.
> - `Cache-Control` gives you the middle ground. In December 2026 Bitly answered `301` with `max-age=90`, so a browser may remember it for 90 seconds.

## Deep dives

### How do you make codes that never repeat?

![Cutting the link repeats, hashing sometimes repeats, counting never does](visuals/short-codes.json)

Count. A counter gives each link its own number, and base 62 (`0-9`, `a-z`, `A-Z`) writes that number in few characters.

- **Six characters** give 56.8 billion codes, over 150 years at this rate.
- **Hashing works too**, but every new code needs a check, and sometimes another try.
- **The catch**: codes in a row are easy to guess, so anyone can walk through your links.

> **More detail.**
>
> - Start the counter at 1 billion and every code has six characters from the first day.
> - To hide the order, scramble the number with a secret, reversible step before writing it in base 62. It stays unique.
> - Keep chosen endings apart: ask for at least seven characters, so none can match a six-character code.
> - A random code behaves like a hash: check, then retry. The primary key does the check for you when the insert fails.
> - A short code is not a password. Private pages need their own login.

### How do many servers share one counter?

![Two servers take a thousand numbers each, and one crashes with numbers left](visuals/short-ranges.json)

One server is a single point of failure, and two counters would repeat each other. So keep one counter, and let each server take a thousand numbers at a time.

- **Little traffic**: the counter is asked once in a thousand links.
- **No waiting**: between two asks, a server works alone.
- **Lost numbers** cost nothing, as there are billions left.

> **More detail.**
>
> - A sequence in Postgres that goes up by 1,000 does this, and so does `INCRBY` in Redis.
> - Redis copies to its replicas a moment later, and so does a database unless you make it wait. If the main one dies, the new one may hold an older count and give out the same numbers **again**. Skip ahead after a failover, and let the primary key refuse any repeat.
> - With several regions, give each its own range, such as 1 to 2 billion and 2 to 3 billion. They never have to talk.

### How do you serve 120,000 clicks a second?

![108,000 clicks a second stop at the cache and 12,000 reach the database](visuals/short-reads.json)

Put a [cache](wiki:caching-basics) in front of the database. Links suit it well: they are tiny, they hardly change, and a few of them get most of the clicks.

- **50 GB** holds the 100 million busiest links, which fits in memory.
- **Read copies** of the database take the misses, and one can take over if the main one fails.
- **A link that goes viral** is a [hot key](wiki:caching-basics#hot-keys): keep it in each server's memory too.

> **More detail.**
>
> - 100M links at 500 bytes are 50 GB. Nine hits in ten is an assumption to say out loud, then measure.
> - A CDN can answer near the user and save the long trip. You pay for it with less control: a click it answers has to be counted there, and a link you end has to be removed from every location.
> - A read copy can be a moment behind. If a fresh link is missing there, ask the main database before you answer `404`.

### What happens when a link ends?

![A copy kept for 24 hours outlives a link that ends in two](visuals/short-expiry.json)

The database knows the end date, and the cache only knows how long to keep a copy. Set that time to whatever is shorter: your usual 24 hours, or what the link has left.

> **More detail.**
>
> - Store the end date in the copy too, and check it on each click. That covers clocks that differ slightly.
> - Removing old rows can wait for a nightly job, because each click checks the date anyway.
> - Never give an ended code to someone else. Old posters still carry it.

### The whole design

![The final design: clicks go through a cache, new links go to the main database](visuals/short-design.json)

Clicks and new links have separate servers, so you can add to the busy side alone. If you remember one drawing of this page, take this one.

> **More detail.**
>
> - **What to say in order**: a thousand clicks for each link, a counter for the codes, ranges for many servers, a cache for the clicks.
> - **Expect a follow-up on statistics**: put each click on a queue and count it later, so the redirect never waits.
> - **Expect a follow-up on abuse**: a [rate limit](wiki:api-design#rate-limiting) on new links, and a check of the address against a list of known bad sites.
> - **If the cache goes down**, the full 120,000 clicks fall on the database. Run several cache servers, so losing one costs only its share.
