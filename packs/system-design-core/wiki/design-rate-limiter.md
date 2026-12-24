+++
title = "Design a rate limiter"
topics = ["Case studies"]
order = 4
+++

![300 requests a minute reach the limiter: 60 go on to the API and 240 get a 429](visuals/limit-idea.json)

A rate limiter decides how often each client may call an API, and turns the rest away. Here the API sells weather forecasts. Counting is easy on one server, so the interview is about counting right on many.

## Functional requirements

![Four features to offer and three to leave out](visuals/limit-scope.json)

Two features make the product: limit each client, and tell it clearly when it is over. Then offer the other two.

- **Whom to count by**: the API key, the user, or the address when nobody is signed in.
- **What a rule looks like**: 60 requests a minute, and at most 10 at once.
- **Several rules**: a request must pass all of those that apply to it.

> **More detail.**
>
> - An address is a weak name: a whole office can share one, and an attacker can use many.
> - A proxy passes on the client's address in `X-Forwarded-For`, which anyone can fake. Trust only the part your own balancer added.
> - With IPv6, count by the first 64 bits. One home usually has at least that whole range.
> - A flood from thousands of addresses is a job for a CDN or a protection service.

## Non-functional requirements

![35,000 checks a second on average and 100,000 at the peak, against 50,000 for one store node](visuals/limit-load.json)

Every request is checked, and every check changes a count. So the limiter has to write as often as the API is called.

- **Fast**: a check adds 5 ms at most, so the counts live in memory.
- **Shared**: 20 gateways act as one limit.
- **Available**: a broken limiter must not break the API.
- **Nearly exact** is enough: one request too many harms nobody.

> **More detail.**
>
> - 3 billion requests a day are about 35,000 a second, and we assume three times that at the peak. See [estimation](wiki:back-of-the-envelope).
> - Memory is no problem: a million buckets of about 200 bytes are 200 MB. We split the store because of the number of checks.
> - 50,000 checks a second for one node is a careful guess. Measure yours.

## Core entities

Three small things, and only the bucket changes with every request.

- **Client**: an API key, a user or an address.
- **Rule**: who it is for, which calls, how many a minute, and how many at once.
- **Bucket**: what one client has left under one rule.

> **More detail.**
>
> Rules must not get lost, so they live in a database. Buckets live in memory. A lost bucket costs little: the client starts again with a full one.

## API design

![A refused answer has a 429, Retry-After and headers that are not standards yet](visuals/limit-answer.json)

What matters most is what a refused client is told: `429 Too Many Requests`, and `Retry-After` with the seconds to wait.

- **`take(client, call)`** is the check itself: yes or no, what is left, how long to wait.
- **`PUT /v1/rules/{id}`** lets our own team change a rule.
- **Refuse at once.** Holding requests in a queue only moves the problem.

> **More detail.**
>
> ```text
> take("surf-app", "GET /v1/forecast")
>   yes, 9 left
>   no, wait 1 s
>
> HTTP/1.1 429 Too Many Requests
> Retry-After: 1
>
> PUT /v1/rules/surf-app
>   { "per_minute": 300, "at_once": 50 }
> ```
>
> - In December 2026 the `RateLimit` headers are still an IETF draft, and details change between versions.
> - Many APIs send `X-RateLimit-Limit`, `-Remaining` and `-Reset`, which don't mean the same everywhere. Document yours.
> - Good clients add a small random wait, so they don't all come back together. See [backoff](wiki:networking#timeouts-retries-and-backoff).

## High-level design

### Where the limiter sits

![The limiter in each server, as its own service, or in the gateway](visuals/limit-places.json)

Put it in the API gateway, which every request passes anyway. Refused requests cost the servers nothing.

- **The cost**: the gateway sees the key, the address and the path, and little else.
- **A rule that needs more**, such as "3 reports a project", belongs in the server.

### Count with a bucket of tokens

![A bucket of ten tokens empties in one burst and gets a token back each second](visuals/limit-bucket.json)

Each client has a bucket. Its size is the burst you allow, and its refill is the pace over time. Apps ask in short bursts, so this fits them.

> **More detail.**
>
> - No timer refills it. Store the tokens and the time of the last visit, and work out the refill at the next one.
> - A missing bucket counts as full. Ours is full after 10 quiet seconds, so it can expire then, and only active clients take up memory.
> - A costly call can take more than one token.

### Why not a simple count?

![120 requests in two seconds: a fixed window lets in 120, a sliding window 60, a token bucket 11](visuals/limit-ways.json)

A fixed window is the simplest, and its edge lets in twice the limit. A sliding window closes that hole. So does a token bucket, which also sets burst and pace separately.

- **Fixed window**: one count a minute. Fine for loose limits, such as 1,000 a day.
- **Sliding log**: keeps the time of every request. Exact, but that is up to 60 entries a client.
- **Sliding counter**: mixes the counts of this minute and the last. Small, and nearly exact.
- **Token bucket**: two numbers a client, and our choice.

> **More detail.**
>
> - The sliding counter at 9:01:15 takes all of this minute's count and 45/60 of the last one's. It assumes that the last minute was evenly busy.
> - The bucket's cost: a full one gives 10 at once and 60 more over the minute, so 70 in all. Say so if the limit is strict.
> - Amazon API Gateway uses a token bucket too, and calls its limits targets.

### Share the count

![Two gateways with their own counts let in 20 requests, and one shared bucket lets in 10](visuals/limit-split.json)

With a count in each gateway, a limit of 10 becomes 10 in each. Keep the buckets in one store that all gateways ask, such as Redis. It costs one short trip a request.

## Deep dives

### What if two gateways take the last token?

![Two gateways read the same last token, and one command that reads and takes it prevents that](visuals/limit-race.json)

Reading first and writing later leaves a gap, and another gateway fits in it. Let the store do the whole check as one step that nothing can interrupt.

- **In Redis** this is a short Lua script: refill, check, take, save.
- **Several rules**: the same script checks them all, and takes tokens only if all agree.

> **More detail.**
>
> - `MULTI` and `EXEC` alone don't help, because the count is read before them. `WATCH` notices the change, but then you have to try again.
> - Use the store's clock in the script (`TIME`), so gateways with slightly different clocks agree.
> - For a plain window you need no script. `INCR` adds one in a single step, and since Redis 8.8 `INCREX` can also hold the limit and set the end of the window.

### How do you handle 100,000 checks a second?

![Four nodes share the checks, and a client that floods its node is stopped at the gateways](visuals/limit-nodes.json)

Split the buckets over four nodes [by client](wiki:sharding#choosing-a-shard-key). One client can still flood its node, so gateways remember who was just refused.

- **Half full on purpose**: traffic can double before a node is full.
- **The limit stays the same**: a refused client has no token before that moment anyway.
- **A big client within its limit**: let gateways take its tokens 100 at a time.

> **More detail.**
>
> - Redis Cluster cuts the keys into 16,384 slots and gives each node a part of them. That does the job of a [hash ring](wiki:consistent-hashing-basics).
> - A script can only touch keys of one slot. Write the client in braces, as in `{surf-app}:all` and `{surf-app}:history`, and both buckets land together.
> - Taking 100 tokens at a time means one trip in 100 requests. Tokens a gateway holds and doesn't use make the limit less exact.
> - One limit for the whole API would be a single [hot key](wiki:caching-basics#hot-keys). Give each gateway a twentieth of it.

### What if the store is down?

![Forecasts are let in without a count, and sign-in tries are refused with a 503](visuals/limit-down.json)

Decide this for each rule, before it happens. We let forecasts in: the limiter is there to protect the API, and refusing everybody would take it down.

- **Don't let in everything**: each gateway falls back to a rough count of its own.
- **Don't wait**: after 5 ms without an answer, count the store as down.
- **Refuse with `503`**, as the client did nothing wrong.

> **More detail.**
>
> - A copy of each node takes over when it fails. Redis copies a moment later, so a few tokens may be spent twice, which is harmless here.
> - The store may be down because traffic is very high, the worst time to stop counting. So keep the rough count: each of the 20 gateways allows a twentieth.
> - Stop asking a store that keeps failing, with a [circuit breaker](wiki:networking#cascading-failures-and-circuit-breakers).
> - Raise an alarm. From outside, a limiter that lets everything in looks healthy.

### How do you change a rule without a restart?

![A new rule is saved once, and each gateway picks it up within ten seconds](visuals/limit-rules.json)

Keep the rules in a database and a copy in each gateway. Asking for changes every 10 seconds is simple, and nobody notices the delay.

> **More detail.**
>
> - If the database is down, gateways go on with the copy they have.
> - Pushing changes is faster, but a gateway can miss one, so keep the regular check.
> - Send the size and the pace with each check, so the store needs no rules.
> - Try a new rule without refusing anyone first, and see who it would have stopped.

### The whole design

![The final design: gateways check, four store nodes count, and rules come from a database](visuals/limit-design.json)

The API servers see only what passed. If you remember one drawing of this page, take this one.

> **More detail.**
>
> - **What to say in order**: the limiter in the gateway, a token bucket for each client, one shared store, one step for each check, nodes split by client.
> - **Expect a follow-up on many regions**: give each its own store and its own part of the limit. A trip to another continent takes far longer than 5 ms.
> - **Expect a follow-up on watching it**: how many requests each rule refuses, how long a check takes, and how often gateways fall back.
