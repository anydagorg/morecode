+++
title = "Design a dating app"
topics = ["Case studies"]
order = 11
+++

![Jonas says yes on Tuesday and Maya on Sunday, and at that moment it is a match](visuals/dating-match.json)

Apps like Tinder and Bumble show one person at a time, and you swipe yes or no. Two yeses make a match. The hard part: miss no match, and never show anyone twice.

## Functional requirements

![Four features to offer and four to leave out](visuals/dating-scope.json)

See people, answer, hear about a match. An answer stays private until there are two yeses.

- **Who to meet**: age and distance, and it has to fit both people.
- **Messages are out**: [chat](wiki:design-chat) is a design of its own.
- **Ask about second chances**: does a no last for good?

> **More detail.**
>
> - This page answers: a no lasts until the person asks to start again.
> - Everyone is an adult, and the age is checked before a profile is shown.
> - Blocking someone works both ways, and at once.

## Non-functional requirements

![1,000 stacks opened, 21,000 swipes and 210 matches a second at the peak](visuals/dating-load.json)

Most products read more than they write. Here every swipe is a write, and each stack brings 20 of them.

- **Exact matches**: never missed, and never made twice.
- **Fast**: the first card shows within 200 ms.
- **No repeats**: nobody comes back after a swipe.
- **Room to grow**: 600M swipes a day, up to 22 TB a year.

> **More detail.**
>
> - We assume 10M people a day, 60 swipes each, and three times the average in the evening. See [estimation](wiki:back-of-the-envelope).
> - 600M rows of 100 bytes are 60 GB a day. In practice it is less, as two swipes can share a row.
> - Swipes choose consistency, as two answers have to meet. Stacks choose availability: an older stack beats an empty screen. See the [CAP theorem](wiki:cap-theorem#different-choices-for-different-features).

## Core entities

![A table with one row for each pair and the answer of each person; Jonas and Maya both said yes](visuals/dating-pair.json)

Store the pair, with both answers in one row. A match is then a row with two yeses.

- **Person**: name, age, photos, and who to meet.
- **Pair**: two people and their answers.
- **Stack**: the next 100 ids to show to one person.
- **Seen**: everyone that person has swiped on.

> **More detail.**
>
> - The key is the two ids, the smaller one first. Whoever swipes, the server finds the same row.
> - Photos go to object storage. See [file storage](wiki:design-file-storage).

## API design

![GET stack returns 20 cards, PUT swipes sends an answer, GET matches lists the matches](visuals/dating-api.json)

The reply to a swipe says whether it made a match. A `false` means "no" or "no answer yet", so nobody learns of a no.

- **`GET /v1/stack`** gives the next 20 cards.
- **`PUT /v1/swipes/{id}`** saves an answer. It is [safe to repeat](wiki:api-design#methods-and-idempotency).
- **`GET /v1/matches`** lists everyone who said yes too.

> **More detail.**
>
> ```text
> GET /v1/stack
>   200 { "cards": [{ "id": 71, "name": "Jonas", "age": 36, "km": 3 }] }
>
> PUT /v1/swipes/71
>   { "says": "yes" }
>   200 { "match": true }
> ```
>
> - The server takes Maya's id from her login, as an id in the request could be anyone's.
> - Round the distance to a kilometre and never send a position. Exact distances can give away where someone lives.

## High-level design

### Build a stack

![2,600 people fit, 700 of them are already seen, and the best 100 of the rest go into Maya's stack](visuals/dating-build.json)

A **builder** works ahead of time. It finds who fits, drops the people Maya has seen, and keeps the best 100 ids in a cache.

- **Both ways**: Jonas must also want to meet someone of 34.
- **The best first**: people who used the app this week, as they may answer.
- **What is near** is taught in [local delivery](wiki:design-local-delivery#how-do-you-find-the-shops-near-enough).

> **More detail.**
>
> - The counts are assumptions for a big city.
> - The index is a copy of the profiles in a search engine such as Elasticsearch, with a [geospatial index](wiki:database-indexing#geospatial-indexes). It is a moment behind.
> - 100 ids of 8 bytes for 10M people are 8 GB, so all the stacks fit in memory.

### Swipe, and match

![Maya's yes joins Jonas's in the row; she sees the match in the reply and he gets a push](visuals/dating-swipe.json)

Maya reads the match in the reply. Jonas gets a **push**, a message that reaches his phone while the app is closed.

- **One statement** writes her answer and gives back both.
- **A push can get lost**, so the match is also in Jonas's list of matches.

> **More detail.**
>
> - Apple calls its push service "best-effort". It keeps a message for a phone that is off for 30 days at most.
> - Name the push after the pair: `apns-collapse-id` at Apple, `tag` on Android. Sent twice, the second replaces the first.

## Deep dives

### What if both swipe at the same moment?

![With two rows, both look and find nothing; with one row, the second yes sees the first](visuals/dating-moment.json)

With two rows, each can look before the other has saved. In one row, the answers go in one after the other, and the second gets both back.

- **Never missed**: writes to one row take turns, so one yes is always second.
- **Never twice**: one pair has one row, so it is one match.
- **The cost**: a short wait, as only two people ever write to a row.

> **More detail.**
>
> ```sql
> INSERT INTO pairs (low_id, high_id, low_says)
> VALUES (42, 71, 'yes')              -- Maya is 42, Jonas is 71
> ON CONFLICT (low_id, high_id) DO UPDATE SET low_says = 'yes'
> RETURNING low_says, high_says;      -- yes, yes: a match
> ```
>
> - Two rows and one transaction still miss it. At Postgres's default level, neither side sees what the other has not committed yet.
> - Saving first and looking after never misses, but both can find the match. You then need a unique row for each match.
> - DynamoDB does it with `UpdateItem` and `ReturnValues: ALL_NEW`. In Cassandra a plain write doesn't read the row, and one with a condition is slower.

### How do you store 21,000 swipes a second?

![Split by who swipes, the two answers are in two databases; split by pair, they are in one](visuals/dating-shard.json)

Split the rows over 16 databases, by pair. Both answers land in the same place, so the one statement still works.

- **For each database**: 1,300 swipes a second, and at most 1.4 TB a year.
- **Popular people** don't overload one database, as each pair is another row.
- **The cost**: whom Maya has seen is spread over all 16. So a **worker** keeps a list for each person.

> **More detail.**
>
> - Hash the two ids to choose the database. See [choosing a shard key](wiki:sharding#choosing-a-shard-key).
> - Give each database a copy that confirms every write, so a crash loses no yes.
> - The worker reads the database's own log of changes ([**change data capture**](wiki:change-data-capture)). It sends the push too, so a match is told even if the server stops right after the write.
> - It may read a change twice after a restart, which is harmless: the same id is added, the same push replaced.

### How is a stack ready and still right?

![The stack is ready with 100 ids; two of the first 22 no longer fit, so Maya gets 20 good cards](visuals/dating-open.json)

Keep only ids in the stack, and read the profiles when the cards go out. Whoever paused, moved away or was blocked is then dropped.

- **Build it when she opens the app**: right, but she waits for seconds.
- **Store finished cards for a day**: fast, but some have left.
- **Ids early, profiles late**: fast and right, for one more read. Our choice.

> **More detail.**
>
> - An id leaves the stack when Maya swipes on it. The builder skips whoever is still in there.
> - Build the whole stack again when she changes who she wants to meet, or travels to another city.
> - Build it again each night too, for those who opened the app in the last week. Then new people get in.

### How do you never show someone twice?

![Hugo and Oscar turn on switches; Karim has two that are off, so he is surely new](visuals/dating-filter.json)

Keep a **Bloom filter** for each person: a row of bits, the switches in the picture. Each id turns on a few. If one of them is off, that id was never added.

- **Small**: 24 KB for 20,000 people, where a list of ids takes 160 KB.
- **For everybody**: 240 GB instead of 1.6 TB, so it fits in memory.
- **Start without it**: while lists are short, reading them is simple and exact.

> **More detail.**
>
> - A real one uses 9.6 bits for each id and turns on 7 of them, for 1 mistake in 100. Redis has `BF.ADD` and `BF.EXISTS`.
> - The worker is a moment behind, so the phone also remembers its last swipes and skips those people.
> - You can't take one id out, as others share its bits. To start again, build a new filter.
> - The seen list in the database is the truth, and a lost filter is built again from it.

### What can the filter get wrong?

![A new person can be taken for seen, which is harmless; a seen person is never taken for new](visuals/dating-wrong.json)

It can say "seen" about someone new, and never the reverse. Maya misses a card now and then, and nobody comes back after a no.

- **How often**: 1 in 100 when the filter is full, far less before.
- **You choose the rate**: 1 in 1,000 takes 36 KB instead of 24.
- **Where it would hurt**: someone who already said yes to Maya. Check those few exactly.

> **More detail.**
>
> - If the filter hid Jonas, a match would be lost. So the worker keeps a short list of people who wait for Maya's answer, and the builder looks up their pair rows.
> - Don't mark them in the stack, as their yes is private.
> - Past 20,000 people mistakes get common. Build a bigger filter from the seen list before that.

### The whole design

![The final design: a builder fills stacks ahead of time, and swipes go to one row for each pair](visuals/dating-design.json)

Stacks and swipes meet at the seen filters: the worker fills them, and the builder reads them.

> **More detail.**
>
> - **What to say in order**: one row for a pair, split by pair, stacks built early and checked late, a filter for who was seen.
> - **Expect a follow-up on fake profiles**: a [limit on swipes](wiki:design-rate-limiter) slows down programs that say yes to everyone.
> - **If the worker stops**, matches still show in the reply. Pushes and filters are late, and catch up from the log.
