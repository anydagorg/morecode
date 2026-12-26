+++
title = "Design a gaming leaderboard"
topics = ["Case studies"]
order = 9
+++

![Kofi wins 100 points and climbs from place 3,750,000 to place 3,600,000](visuals/leader-climb.json)

A racing game for phones shows every player their place in this month's season. Sorting ten names is easy. The interview is about the place of **one player among 30 million**, right after each race.

## Functional requirements

![Four features to build and three to leave out](visuals/leader-scope.json)

Everyone knows the top 10, but most players look for themselves. Agree early that every player gets a place.

- **Points only go up**: 100 for a win, fewer for the others.
- **Equal points**: whoever got there first is ahead.
- **Ask how exact a place must be.** "Top 12%" is much cheaper than 3,600,000.

> **More detail.**
>
> - Boards for friends are a good follow-up. With 200 friends, read their 200 scores and sort them in the service.

## Non-functional requirements

![600 results a second on average, 6,000 at the peak, and 12,000 looks a second at the peak](visuals/leader-load.json)

Results and looks are both frequent, and each result moves many other players. A saved place would be wrong a second later.

- **Fast**: a place in less than 100 ms.
- **Fresh**: your own win counts when you next look.
- **Honest**: nobody can send themselves points.
- **Never lost**: the list may break, but the results may not.

> **More detail.**
>
> - 10 million players a day, five races and two looks a race are assumptions. That is 50 million results and 100 million looks a day.
> - We assume a peak of ten times the average, in the evening. See [estimation](wiki:back-of-the-envelope).
> - In a month, 1.5 billion results at about 50 bytes are 75 GB.

## Core entities

The first two are the truth. The third can be built again from them at any time.

- **Result**: one player in one race, with the points and the time it ended.
- **Total**: one player's points in one season.
- **Sorted list**: all totals of a season, in order, in memory.

> **More detail.**
>
> The key of a result is the race and the player together, so the database refuses the same result twice.

## API design

![One call brings a result and two calls read the board](visuals/leader-api.json)

Apps can only read. The call that adds points is open to our own game servers alone.

- **`POST /results`** adds a race's points.
- **`GET /top`** returns the best ten with their names.
- **`GET /players/{id}`** returns one place, and the neighbours if asked.

> **More detail.**
>
> ```text
> POST /v1/results
>   { "race": 812, "player": "p4471", "points": 100, "ended": "2027-03-24T20:14:00Z" }
>   200 { "total": 12500 }
>
> GET /v1/players/p4471?season=2027-03&around=2
>   200 { "points": 12500, "place": 3600000, "above": [...], "below": [...] }
> ```
>
> - The game servers prove who they are with [a key or a certificate](wiki:api-design#authentication-and-authorization), on a private network.
> - The list holds only player ids. Names and pictures come from a cache of profiles.

## High-level design

### Add a result

![Kofi's phone sends his moves, the game server sends the result, and the database and then the list get the total](visuals/leader-result.json)

Anyone can change what their own phone sends, so points come from the **game server**. Store the result first, then put the new **total** in the list.

- **A total, not "+100"**: if a call is repeated, "+100" counts twice and 12,500 doesn't.
- **The order is safe**: totals only go up, so the list keeps the higher one.

> **More detail.**
>
> - In Redis: `ZADD season:2027-03 GT 12500 p4471`. `GT` changes a score only if the new one is greater, and still adds new players.
> - `ZINCRBY` adds to a score and needs no total, but a repeated call counts twice.
> - If points can also go down, drop `GT` and send a version number with each total.

### Read the board

![The top 10, Kofi's place, and the two players above and below him](visuals/leader-reads.json)

A **sorted set** in Redis keeps all players in order as points change. All three screens are then short reads of one list.

> **More detail.**
>
> - Top 10: `ZRANGE season:2027-03 0 9 REV WITHSCORES`. `REV` starts from the highest.
> - My place: `ZREVRANK season:2027-03 p4471`. It counts from 0, so add 1.
> - Near me: if that gave 3,599,999, ask `ZRANGE` for 3,599,997 to 3,600,001 with `REV`.
> - The top 10 is the same for everyone. Keep it in each server for a second, and most looks at it never reach Redis.

## Deep dives

### Why not ask the database?

![The database counts 3,600,000 entries and the sorted set takes about 50 steps](visuals/leader-count.json)

An [index](wiki:database-indexing#b-trees) on points finds Kofi's score at once. But his place is the **number of entries ahead of it**, and the database has to count them.

- **The top 10 is fine there**: ten entries from the end of the index.
- **One place took half a second** in our small test, and we need thousands a second.
- **Counting ahead of time** fails too: one win moves 150,000 players.

> **More detail.**
>
> - Our test, on one ordinary computer: `SELECT count(*) … WHERE points > 12500` took 0.4 to 0.6 seconds in Postgres 17, for 3.6 million entries. Redis 7.4 answered about 77,000 `ZREVRANK` a second, on a list of 3.75 million.
> - For a few thousand players, the database alone is the right answer. Say so.

### How does a sorted set find a place?

![Jumps of 3, 2 and 1 players lead to Kofi, who is 6th](visuals/leader-skip.json)

It is a **skip list**: a sorted list with faster lines above it. Each jump knows how many players it passes, so the sum of the jumps is the place.

- **Finding a place** takes about log n steps, and so does moving a player.
- **Ten times the players** adds only about seven steps.

> **More detail.**
>
> - In Redis, one player in four is also a stop on the next line up, chosen at random. That gives about 50 steps for 30 million.
> - Redis keeps the lowest score first. `ZREVRANK` counts from that side and subtracts from the number of players.

### Who is ahead with equal points?

![Kofi and Zoe have 12,500 points: ordered by name, sharing a place, or first to get there](visuals/leader-ties.json)

About 1,500 players share each score near Kofi's, so this rule matters. Put the **time left in the season** behind the points, in one number.

- **More time left** means you got there earlier, so you are ahead.
- **The cost**: every reader has to take the points out of that number.

> **More detail.**
>
> - The number is points × 10,000,000 + seconds left. For Kofi that is 125,000,618,360.
> - A Redis score is a double, which is exact for whole numbers up to 2⁵³, about 9 × 10¹⁵. With 100,000 points we reach 10¹².
> - `GT` still works: more points always make a greater number.
> - To share a place, use `ZCOUNT` for the players with more points, and add 1.

### What happens at midnight?

![Results move to an April list at midnight, and a late one from 23:59 still goes to March](visuals/leader-season.json)

Nothing has to be emptied. The season is part of the list's name, and the time a race **ended** picks the season.

- **Ten more minutes**: late results still count, then March closes.
- **Prizes** use the closed list, copied to the database.

> **More detail.**
>
> - Redis creates a sorted set when its first member is added, so no job has to run at 00:00.
> - Delete the old list with `UNLINK`, which frees the memory in another thread. `DEL` on 30 million players would block everyone else.

### What if one node is not enough?

![Split by points, two nodes answer for Kofi's place; split by player, all four do](visuals/leader-split.json)

One node is enough here: 30 million players take about 3 GB. With ten times the players, 180,000 calls a second are too many for one, so split the list.

- **By points** if every place must be exact. A place needs one node and a few counts.
- **Its cost**: a player who crosses a border changes nodes, and the top nodes are busier.
- **By player** if "top 12%" will do. Any one node is a fair sample, so ask only that one.
- **For the best 1,000**, keep an exact list and show exact places.

> **More detail.**
>
> - We measured 95 bytes a player, with 9-character ids and Redis 7.4: 2.8 GB for 30 million, and 28 GB for 300 million.
> - We plan at most 50,000 calls a second for one node. That is a careful guess, so measure yours.
> - Redis Cluster places whole keys. One sorted set stays on one node, so give each part its own key.
> - `ZCARD` gives the size of a part in one step.
> - When a player crosses a border, add them to the new part first, then remove them from the old one.
> - On day 1 everyone has few points and sits in the lowest range. Use many small ranges, and move them between nodes. See [sharding](wiki:sharding#range-sharding).

### What if the node with the list is lost?

![The copy takes over without Kofi's last win, and the database sends his total again](visuals/leader-lost.json)

A copy takes over in seconds, but it can miss the last moment. The database has every total, so send the recent ones again.

- **If both are lost**, send all 30 million totals. That takes a few minutes.
- **Until then**, hide the places and let people race.

> **More detail.**
>
> - Redis copies to its replicas without waiting for them, so a fresh write can be lost.
> - Run the same repair every minute: send all totals that changed in the last two. It also fixes a write to the list that failed.
> - Our test loaded about 176,000 players a second, so 30 million take about 3 minutes, plus reading them from the database.

### The whole design

![The final design: results go to the database and then the list, and looks go to the list alone](visuals/leader-design.json)

The database keeps what happened, and the list answers "where am I?". Losing the list then costs a few bad minutes, and no points.

> **More detail.**
>
> - **What to say in order**: a place is a count, a sorted set counts fast, points come from the game server, the list can be built again.
> - **Expect a follow-up on live updates**: ask again after each race. Places change too often to push each change.
