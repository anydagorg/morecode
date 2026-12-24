+++
title = "Design a web crawler"
topics = ["Case studies"]
order = 16
+++

![A crawl starts with one link of a garden site, finds five more by itself, and ends with six texts](visuals/crawl-idea.json)

A crawler visits web pages and follows their links to more pages. Ours fills a public archive with the text of 6 billion pages. The hard part is to be fast over the whole web and slow on each single site.

## Functional requirements

![Three things the crawler must do, one to offer and four to leave out](visuals/crawl-scope.json)

The crawler finds its own work, so agree on where it stops: which kinds of page, how many, and by when.

- **Start**: a list of known sites. Everything else is found through links.
- **Result**: the text of each page, once.
- **Rules**: a site can say what may be fetched, and we listen.

> **More detail.**
>
> - Good questions to ask: is it one crawl, or does it go on for ever? Only web pages, or files too?
> - This page answers: one crawl, HTML pages only. Changes are for a later crawl.
> - Some pages are empty until their scripts run. Reading them takes a real browser, which costs far more.

## Non-functional requirements

![5,000 pages to fetch and 250,000 links to check each second](visuals/crawl-load.json)

The deadline sets the pace: 6 billion pages in 14 days are 5,000 a second. Checking links is the busier job.

- **Polite**: one page every 5 seconds from any one site.
- **On time**: finished in 14 days.
- **Nothing lost**: a crash delays a page and never drops it.
- **Never stuck**: no site can keep us busy for ever.

> **More detail.**
>
> - The 50 links and 100 KB of a page and the pause of 5 seconds are assumptions.
> - 6 billion pages of 100 KB are 600 TB, and the traffic is 500 MB a second. See [estimation](wiki:back-of-the-envelope).

## Core entities

Three things are enough. The link matters most: its state says what is left to do.

- **Site**: its rules, its pause, and when it may be asked again.
- **Link**: an address and a state: waiting, started, done or dropped.
- **Page**: the bytes as they came, the text, and a fingerprint of the text.

> **More detail.**
>
> - The key of a link is its site and path together. The database refuses a second row with the same key, so a known link can't be added twice.
> - A link also stores how often it failed and when to try it next.

## API design

![What six answers of a site mean, and what the crawler does after each](visuals/crawl-answers.json)

Our own API only starts a crawl and watches it. What shapes the design is HTTP, where millions of sites answer as they like.

- **`POST /v1/crawls`** takes the list of sites and the limits.
- **`GET /v1/crawls/{id}`** counts the pages done, waiting and dropped.
- **`Retry-After`**: the site says how long to stay away. Wait at least that long.

> **More detail.**
>
> ```text
> POST /v1/crawls
>   { "start": ["https://fern-garden.example/"], "pages_a_site": 200000, "depth": 20 }
>   201 { "id": "c7" }
>
> GET /roses HTTP/1.1
> Host: fern-garden.example
> User-Agent: AtticBot/1.0 (+https://attic.example/bot)
> ```
>
> - Say who you are in `User-Agent`. An annoyed owner can then write to you.
> - `Retry-After` holds seconds or a date. It is optional, so have a wait of your own.
> - A `304` comes only if we send the `ETag` of our copy in `If-None-Match`. That makes a later crawl much cheaper.

## High-level design

### Fetch first, read later

![A fetcher stores the page of the garden site, and a reader takes its text and links out later](visuals/crawl-page.json)

Use two kinds of worker, with a queue between them. Fetching waits for slow sites and reading keeps a processor busy, so each grows alone.

- **The gain**: a mistake in reading never sends us back to the sites.
- **The cost**: 600 TB of raw pages, until their texts are checked.

> **More detail.**
>
> - The queue holds only the place of the page. Queues are made for small messages: Amazon SQS takes 1 MiB at most.

### A queue for each site

![A fetcher takes turns between three sites, so each of them rests while it is busy elsewhere](visuals/crawl-queues.json)

One long queue would send out a page's 50 links together, and most of them lead to one site. With a queue for each site, the fetcher takes whichever site has rested.

> **More detail.**
>
> - At 5,000 pages a second and 5 seconds a site, 25,000 sites must have a page ready at any moment.
> - If a page takes longer than the pause, wait for it. Never have two requests open at one site.
> - SQS fits badly here. It can delay a message for 15 minutes at most, and has no pause for each site.

### Ask for the rules first

![A rule keeps us out of /members, a missing file allows everything, and a server error allows nothing](visuals/crawl-robots.json)

`robots.txt` is a small file in which a site says what crawlers may fetch. Get it before the first page, and again each day.

- **It is only a request.** Nothing stops a rude crawler, so obeying is up to us.
- **Missing and broken differ**: a `404` opens the site, a `503` closes it.

> **More detail.**
>
> - The standard is RFC 9309. Rules for our own name replace those for everybody, `*`.
> - The longest rule that fits an address wins, and `Allow` wins a tie.
> - Google treats a `429` for this file like a server error. Do the same, though the standard doesn't ask for it.
> - `Crawl-delay` is not in the standard, and Google ignores it. We follow it if it asks for more than 5 seconds.

## Deep dives

### How do many machines stay polite together?

![Any machine for any site lets two ask at once, and one machine for each site needs no lock](visuals/crawl-split.json)

Give each site to one machine. It holds the site's queue, rules and clock, and asks nobody before a fetch.

- **The other way** is a [shared count](wiki:design-rate-limiter#share-the-count), asked before every fetch.
- **The cost**: when a machine dies, its sites wait until another takes them over.

> **More detail.**
>
> - Hash the site's name into one of 3,000 groups, and give each machine 200 groups. A group moves as a whole. See [consistent hashing](wiki:consistent-hashing-basics).
> - Readers send each new link to the group of its site.
> - The machine also remembers the site's IP address for as long as DNS allows, which saves a lookup before each page.
> - Many small sites can share one server. Keep a pause for each IP address too.

### How many machines finish in time?

![10 machines need 13.9 days, 15 need 9.3, and a site of a million pages needs 58 whatever you add](visuals/crawl-time.json)

One machine fetches about 500 pages a second, so 10 would just make it. Take 15, and keep over four days for retries and crashes.

- **Why 500**: 1,000 requests open at once, 2 seconds each.
- **A big site**: a million pages, 5 seconds apart, take 58 days on any number of machines.
- **So set a limit**: 200,000 pages a site take 11.6 days. Start the big sites first.

> **More detail.**
>
> - Both numbers for one machine are guesses to measure.
> - The crawl slows down near the end, when only a few big sites have pages left.
> - Give up on a page after 30 seconds, or a few dead sites hold all the open requests.

### What if a page or a machine fails?

![Machine 1 crashes in the middle of a page, and Machine 7 takes its sites over and fetches it again](visuals/crawl-crash.json)

A link is done only when its page is stored. Until then, any machine that gets the site starts it again.

- **A lease** is a right that ends unless it is renewed, here after 30 seconds.
- **A page that fails** waits 1 minute, then 10, then an hour, then a day. Drop it after five tries.
- **A site that is down** rests as a whole, so its other pages lose no tries.

> **More detail.**
>
> - The next try is saved with the link, so a crash doesn't forget it. Add a small random wait. See [backoff](wiki:networking#timeouts-retries-and-backoff).
> - A system such as etcd keeps leases. The 200 groups of a lost machine go to the other 14, about 14 each.
> - A machine may only have been slow, and wake up after its lease has ended. So it checks its lease before each fetch.
> - Fetching twice is safe because `GET` only reads. Both copies are stored in the same place.

### How do you keep the same page only once?

![Cleaning finds two spellings of one address, fingerprints find two addresses with one text, and near copies pass](visuals/crawl-same.json)

Check twice. Cleaning the address saves a fetch, and comparing the texts finds what the address can't show.

- **Clean**: small letters in the site's name, no `:443`, nothing after the `#`.
- **Compare**: look up a hash of the text before you store it.
- **Near copies** need a hash that changes little when the text does.

> **More detail.**
>
> - Say we know 10 billion links. At 16 bytes for a hash of each, that is 160 GB, or 11 GB on each of 15 machines. A plain lookup by key is possible.
> - A Bloom filter needs only 12 GB in all, but wrongly calls 1 new link in 100 known. We would never fetch that page.
> - Capitals in a path can matter, so leave `/Roses` alone.
> - A page can name its main address with `rel="canonical"`. Take it as a hint.

### What about a site that never ends?

![A calendar leads month by month to the year 3467 in a day, until a depth of 20 links stops us](visuals/crawl-trap.json)

This is a **trap**, often built by accident. Every page looks new, so only a limit helps.

- **Depth**: stop 20 links away from the start.
- **Pages**: stop after 200,000 for each site.
- **The cost**: a real page deep in an old archive is missed too.

> **More detail.**
>
> - Limit the length of an address and the size of a page as well, for example to 2,000 characters and 10 MB.
> - Let a person look at the sites that reach a limit. Raise it for a library, and block a trap.

### The whole design

![The final design: links go to fetchers, pages to storage, and readers send new links back](visuals/crawl-design.json)

One machine sets the pace of each site, and any reader can do the rest. If you remember one drawing of this page, take this one.

> **More detail.**
>
> - **What to say in order**: fetch apart from read, a queue for each site, one machine for each site, done only when stored, limits for traps.
> - **Expect a follow-up on fresh pages**: visit the pages that change often more often.
> - **Expect a follow-up on watching it**: pages a second, sites that refuse us, and how long links wait.
> - **If a site complains**, one switch must stop all requests to it at once.
