+++
title = "Design live comments"
topics = ["Case studies"]
order = 13
+++

![Mina's comment on Comet Night goes to the phones of Bo, Lin and 1M others](visuals/live-idea.json)

YouTube and Twitch show comments next to a live video as people write them. The interview is hard because each comment has to reach everyone who is watching, and that can be a million people.

## Functional requirements

![Four features to offer: post, see new ones live, scroll back and go on after a break. Three to leave out](visuals/live-scope.json)

The video itself is out of scope. Another system sends it, and yours only needs its name and whether it is live.

- **Live** means that nobody has to refresh.
- **Older comments** are for people who join late.
- **After a break**, such as a tunnel, the comments go on where they stopped.

> **More detail.**
>
> - Good questions to ask: must every viewer see every comment? Do comments stay after the video ends? Here: only while people can read them all, and yes.

## Non-functional requirements

![2,000 comments a second, 225,000 messages for small videos and 500M for Comet Night](visuals/live-load.json)

Writing is small, and sending is huge. Almost all of it comes from one video, so small videos and a giant one need different care.

- **Quick**: on the screen within 2 seconds.
- **Available**: a comment that comes late is better than an error.
- **Same order** for everyone who watches a video.
- **Uneven**: Rye at six, about baking, has 150 viewers. Comet Night has 1M.

> **More detail.**
>
> - We assume 4M viewers at the peak: 1M on Comet Night, and 3M on 20,000 small videos. Comet Night gets 500 comments a second, and the others 1,500 together. See [estimation](wiki:back-of-the-envelope).
> - Two seconds is enough, because the video is late too. Amazon's low-latency streaming (IVS) can deliver it in under 5 seconds.
> - Storage is small: at 500 bytes a comment, a whole day at the peak is 86 GB.

## Core entities

The first two are stored. The third lives only in a server's memory.

- **Comment**: its video, its number in that video, its author and text.
- **Video**: its name, its host, and whether it is live.
- **Connection**: which viewer is on which server, for which video.

> **More detail.**
>
> - The key of a comment is the video, then the number. A video's comments sit together and in order, so a page is one short read. See [composite indexes](wiki:database-indexing#composite-indexes).

## API design

![Three calls: post a comment, open the stream after 88, and get the comments before 71](visuals/live-api.json)

The middle call is the special one: its answer stays open for as long as the viewer watches.

- **`POST /v1/comments`** posts a comment.
- **`GET /v1/streams/{video}`** sends new comments as they come.
- **`GET /v1/comments`** returns a page of older ones.

> **More detail.**
>
> ```text
> POST /v1/comments
>   { "video": "rye", "text": "What flour is that?" }
>   201 { "number": 90 }
>
> GET /v1/streams/rye?after=88
>   200, Content-Type: text/event-stream
>   id: 89
>   data: { "from": "Bo", "text": "Smells good from here" }
>
> GET /v1/comments?video=rye&before=71&limit=20
>   200 { "comments": [...], "next": 51 }
> ```
>
> - The author comes from the [login](wiki:api-design#authentication-and-authorization), never from the body.
> - Send an [idempotency key](wiki:api-design#methods-and-idempotency) with the `POST`, or a retry shows the comment twice.

## High-level design

### Post a comment

![Ruth's comment gets number 90, is stored, and then goes to the live server and to Theo](visuals/live-post.json)

Store the comment before you show it. Then a lost message can always be read again from the database.

- **The number** goes up by one in each video. It gives the order, and two deep dives use it.
- **Two kinds of server**: one takes comments in, the other holds open connections.

> **More detail.**
>
> - `INCR` in Redis is such a counter. After a failover it may give an old number again. The database refuses the repeat, and the server takes the next one.
> - Ruth's phone shows the comment at once, and marks it as posted when the `201` arrives.

### Get new comments

![Asking every 2 seconds, server-sent events and WebSocket, message by message](visuals/live-ways.json)

Pick **server-sent events** (SSE). A viewer writes about once in half an hour, and a `POST` does that. The rest flows one way.

- **The gain**: it is plain HTTP, and the browser reconnects by itself.
- **The cost**: text only, and an open connection for each viewer.
- **WebSocket** fits when both sides talk all the time, as in a game.

> **More detail.**
>
> - Over HTTP/1.1 a browser opens only 6 connections to a site, so a seventh tab waits. HTTP/2 shares one connection.
> - A proxy may hold the answer back to collect more of it. nginx does so by default, so turn that off.
> - A quiet connection may be closed on the way. Send a line that means nothing every 15 seconds.
> - When the video ends, answer `204`, and the browser stops reconnecting.

### Load older comments

![The stream gives comments 71 to 90 and what follows, the database gives 51 to 70 on request](visuals/live-older.json)

Let the stream begin with the newest 20 comments. Then nothing can fall between the old ones and the live ones.

Scrolling up asks for comments **before 71**. That is the cursor of the [news feed](wiki:design-news-feed#how-do-you-page-while-new-posts-arrive).

> **More detail.**
>
> - With two calls, a comment that is posted between them can be missing from both.
> - The newest 20 come from the live server's memory, so a rush of new viewers doesn't touch the database.

## Deep dives

### How does a comment reach the right servers?

![Servers ask for a channel, and a comment on comet goes to 20 servers and then to a million viewers](visuals/live-channels.json)

Viewers of one video can be on many servers. Give each video a **channel**, and let servers follow only the ones they need. This is **publish and subscribe**.

- **The sender** knows the channel, and no server or viewer.
- **A server** follows a video from its first viewer to its last.
- **The cost**: a simple channel can lose a message. A later section repairs it.

> **More detail.**
>
> - We assume 50,000 connections on a server; measure yours. 4M viewers fill 80 servers, and we run 100 to have room.
> - Redis Pub/Sub fits: a channel needs no setup, and servers can join and leave at any time. In a cluster, use its sharded channels (Redis 7.0), or each message goes to every node.
> - Kafka would also keep the messages. Here the database does that already.

### Which server should a viewer connect to?

![Spread by chance, 150 viewers are on 78 servers; grouped by video, they are on one](visuals/live-group.json)

Keep the viewers of a video together. The balancer reads the video's name in the address, and picks the server with [consistent hashing](wiki:consistent-hashing-basics).

- **Small videos** fit on one server, which follows about 250 of them.
- **Comet Night** fills one server, then another, up to 20.
- **The cost**: the balancer has to read HTTP and know how full each server is.

> **More detail.**
>
> - This is called **bounded loads**: no server gets more than a set share of the average, here 1.25 times 40,000. HAProxy and Envoy offer it.
> - A new server takes over some videos. Viewers who are connected stay on the old one until they leave.

### How does a viewer come back without a gap?

![Theo's phone loses the connection at 88, asks for what came after, and gets 89, 90 and 91](visuals/live-return.json)

The phone knows the last number it got, so it asks for what came after. A live server keeps the last 1,000 comments of each video to answer that.

- **No repeats**: the phone drops a number that it already has.
- **After a long break**, send only the newest 20. Scrolling brings the rest.
- **A server that dies** is the same case, for 50,000 viewers at once.

> **More detail.**
>
> - SSE has this built in. Each event carries an `id`, and the browser sends the last one back in a `Last-Event-ID` header. After a restart, the app adds `after=88` itself.
> - 1,000 comments of 500 bytes for 250 videos are 125 MB.
> - When a server dies, its viewers go to others, which read the latest comments from the database once for each video. Let every phone wait a random moment first. See [backoff](wiki:networking#timeouts-retries-and-backoff).

### What if a server misses a comment?

![The channel loses 89, the server sees the hole when 90 comes, and reads 89 from the database](visuals/live-hole.json)

The numbers have no holes, so a server can see a loss by itself, and repair it before any viewer notices.

- **Wrong order** is caught too: if 90 comes before 89, the server waits a moment.
- **A time** instead of a number would hide the loss.

> **More detail.**
>
> - A comment server can crash after it took number 89, and then there is no such comment. After one second, go on without it.
> - If the last comment is lost, no later one shows the hole. So ask for the video's newest number every few seconds.

### What if comments come faster than people can read?

![Every 100th comment and the host's are shown, which cuts 500M messages a second to 1M](visuals/live-pick.json)

Nobody can read 500 comments a second. Show about 5, and send them together once a second.

- **One rule on all servers**: every 100th number, and all that the host writes.
- **Your own comment** always shows on your phone.
- **The cost**: most comments are seen only by their writers.

> **More detail.**
>
> - All 500 are stored. Videos under 5 a second show everything, and send it at once.
> - The rate comes from the numbers and times of the second before, so each server finds the same "every 100th".
> - Keep only the shown ones in memory. A viewer who was away for 20 seconds gets 100 comments, not 10,000.
> - Another way for giant videos: write the newest comments to a small file each second, and let phones fetch it from a [CDN](wiki:networking#cdns-and-regionalization). No open connections, but comments come a little later.

### The whole design

![The final design: comments are stored, published by video, and sent on by the live servers](visuals/live-design.json)

A comment is stored once and multiplied at the very end. If you remember one drawing of this page, take this one.

> **More detail.**
>
> - **What to say in order**: one comment to many viewers, SSE, a channel for each video, viewers grouped by video, numbers without holes, a limit on what is shown.
> - **Expect a follow-up on removing a comment**: publish the removal with a number of its own, and always show it. A viewer who was away hears of it too.
> - **Expect a follow-up on spam**: a [rate limit](wiki:design-rate-limiter) for each author, before the comment gets a number.
> - **Watch** the time from the `POST` to the screen.
