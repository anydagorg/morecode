+++
title = "Design a news feed"
topics = ["Case studies"]
order = 10
+++

![Posts of Owl Cam, Lena and Marco in one list, the newest first](visuals/feed-idea.json)

Instagram and X are built around a feed: one list with the posts of the accounts you follow. Here the app is for birdwatchers. The design is hard because a post can have millions of readers, and each has a different list.

## Functional requirements

![Four features to offer: publish, follow, read and scroll. Three to leave out](visuals/feed-scope.json)

People publish, follow and read. Settle the order of the feed first, because ranking by interest would be a design of its own.

- **Follow** goes one way: Noor follows Lena, and Lena needs to do nothing.
- **Newest first** is the order on this page.
- **Scrolling** goes back in time, one page after the other.

> **More detail.**
>
> - Good questions to ask: is there a limit on followers? How fast must a post show up? Can people delete posts? Here: no, within 10 seconds, and yes.
> - Photos go to object storage by signed links, as in [file storage](wiki:design-file-storage). A post only holds their addresses.

## Non-functional requirements

![70 new posts a second against 7,000 feed pages, and 50,000 pages at the peak](visuals/feed-load.json)

A hundred pages are read for each new post. Work done once when a post is written can save work on every page.

- **Fast**: a page in 200 ms.
- **Fresh enough**: a post may take 10 seconds to reach every feed.
- **Available**: a feed that is slightly old is better than an error.
- **Uneven**: Lena has 200 followers, and Owl Cam, a camera in a nest, has 8 million.

> **More detail.**
>
> - We assume 60M people a day, 10 visits each and 6M posts. That is 600M pages a day, about 7,000 a second. See [estimation](wiki:back-of-the-envelope).
> - The peak is one event: an owlet hatches, and 3M of Owl Cam's followers open the app within a minute.
> - We also assume that an ordinary post reaches 200 followers, and that a reader follows 200 accounts.
> - Availability wins over consistency: two people may see a post a few seconds apart. See the [CAP theorem](wiki:cap-theorem).

## Core entities

Three things are the truth. The fourth is made from them and can be built again.

- **Account**: a person, or a camera in a nest.
- **Post**: its number, author, text and the addresses of its photos.
- **Follow**: one reader and one account.
- **Stored feed**: for each reader, the numbers of the newest posts to show.

> **More detail.**
>
> - A post's number starts with the time, so a newer post has a larger number. Ours are short: 118, 119, 120.

## API design

![Three calls: publish a post, follow an account, and get the posts before 118](visuals/feed-api.json)

The feed call has no page number. It names the last post the phone has, and a deep dive shows why.

- **`POST /v1/posts`** publishes a post.
- **`PUT /v1/follows/{account}`** follows. Sent twice, it still makes one follow.
- **`GET /v1/feed`** returns the newest posts, or those before the one you name.

> **More detail.**
>
> ```text
> POST /v1/posts
>   { "text": "A kingfisher at the mill", "photos": ["ph_71"] }
>   201 { "id": 118 }
>
> PUT or DELETE /v1/follows/lena
>   204
>
> GET /v1/feed?before=118&limit=20
>   200 { "posts": [...], "next": 97 }
> ```
>
> - The reader comes from the [login token](wiki:api-design#authentication-and-authorization).
> - A `POST` sent twice would show the post twice. Send an [idempotency key](wiki:api-design#methods-and-idempotency) with it.

## High-level design

### Follow an account

![The same follows sorted by reader and by account](visuals/feed-follows.json)

A follow is one small row. Store it in two orders, because the design asks both questions.

> **More detail.**
>
> - In SQL: a primary key of reader and account, and an [index](wiki:database-indexing#composite-indexes) that starts with the account.
> - On many [shards](wiki:sharding): two tables, one split by reader and one by account.

### Do the work early or late

![Copying a post into 200 feeds when it is written, against reading 200 lists for each page](visuals/feed-ways.json)

Sending one thing to many places is called **fan-out**. Do it early, when the post is written: that is a hundred times less work here.

- **Early** (fan-out on write): pages are quick. The cost is copies that nobody may read.
- **Late** (fan-out on read): nothing is wasted, but each page waits for 200 lists.

> **More detail.**
>
> - Start the interview with the late way. It is right for a small app, and its cost explains the next step.

### Publish a post

![Lena's post is stored, answered and then copied into the feeds of 200 followers](visuals/feed-publish.json)

Store first, answer, then copy. The queue lets Lena go on at once, and it takes the pressure when many people post together.

- **Only the number** is copied, so a feed stays small and a post lives in one place.
- **A worker that crashes** loses nothing: the job runs again.

> **More detail.**
>
> - Cut a big job into parts of 1,000 followers. Many workers can share it, and a crash repeats little.
> - Queues such as Amazon SQS may deliver a job twice. That is harmless if a feed holds each number once.
> - A Redis sorted set works that way: adding a number that is there already changes nothing. Its scores are exact only up to 2^53, so use the time as the score and the post's number as the member.
> - Save the job together with the post, or a crash between the two leaves a post that no feed ever gets.

### Read the feed

![Noor's stored feed gives 20 numbers, and a cache gives the posts behind them](visuals/feed-read.json)

A page is two quick reads: the numbers, then the posts. A deleted post is removed in one place, and every feed that names it just skips it.

> **More detail.**
>
> - Read a few numbers more than you need, or skipped posts leave a short page.
> - After an unfollow, a job takes that account's posts out of the feed. After a new follow, one adds its latest posts.
> - The phone gets the photos from a [CDN](wiki:networking#cdns-and-regionalization).

## Deep dives

### How do you serve an account with 8 million followers?

![Owl Cam's post is stored in one list, and added to Noor's feed when Noor reads it](visuals/feed-mix.json)

Use both ways. Copy the posts of ordinary accounts early, and add those of huge accounts late, when a feed is read.

- **The line**: over 100,000 followers, an account's posts are no longer copied.
- **What it saves**: one Owl Cam post would cost as much as almost ten minutes of all other copies.
- **What it costs**: each page reads a few lists more, and has to merge them.

> **More detail.**
>
> - 8M copies at 14,000 a second take 9.5 minutes. Lena's post would wait behind them.
> - Keep the names of the huge accounts a reader follows next to the stored feed.
> - When an account crosses the line, start adding its posts late before you stop copying them, and drop repeats in the merge.

### How long should a stored feed be?

![A stored feed holds 500 numbers in 25 pages, and older pages are built if asked](visuals/feed-length.json)

Keep the newest 500 numbers and drop the rest. Few people scroll past 25 pages, and those can wait a little longer.

- **Small**: 8 KB a feed, about 1 TB for 120M readers.
- **Past the end**: collect the page late, from the posts of the accounts themselves.
- **People who are away**: after 30 days, drop the feed and build it when they return.

> **More detail.**
>
> - 500 lines of 16 bytes, for a post and its author, are 8 KB. With whole posts of 1 KB it would be 60 TB.
> - A Redis sorted set needs several times the raw size, and its compact form ends at 128 entries unless you change the setting. Measure, then split the feeds over nodes by reader.
> - A lost node is no disaster: its feeds are built again from posts and follows. Do it a few at a time, to spare the database.

### How do you page while new posts arrive?

![A new post moves every row down, and the cursor 118 still finds the right place](visuals/feed-pages.json)

Ask for posts **before 118** and never for "page 2". A post keeps its number, while its position moves with each new post.

- **One cursor** works for both lists, as the numbers follow the time.
- **New posts** wait behind a button, so the list doesn't jump under the reader's thumb.

> **More detail.**
>
> - Take 20 posts before the cursor from each list, merge, and keep the first 20.
> - A post that is copied late can land above the cursor. Noor sees it at the next refresh.
> - The cursor still works if post 118 is deleted, because it only says where to start. See [pagination](wiki:api-design#pagination-filtering-and-sorting).

### What if everyone reads the same post?

![One cache node gets 50,000 reads a second, until each feed server keeps the post itself](visuals/feed-hot.json)

A cache spread over many nodes still keeps each post on one of them, so more nodes don't help. Keep [hot keys](wiki:caching-basics#hot-keys) in the memory of the feed servers.

- **It suits posts**: they are read often and hardly ever change.
- **The cost**: an edited or deleted post can stay for 10 seconds more.
- **Owl Cam's list** is just as busy, and gets the same treatment.

> **More detail.**
>
> - Each server keeps what was read last, so nobody has to say which posts are hot.
> - When the copy ends, let one request get a new one while the others wait. See [stampedes](wiki:caching-basics#cache-stampede).
> - If you add likes, keep their number apart from the post, because it changes all the time.
> - The other way is several copies in the cache, on different nodes. Each page still makes a trip then.

### The whole design

![The final design: workers copy posts into stored feeds, and feed servers read them](visuals/feed-design.json)

Writing and reading meet only in the stored data, so each side grows alone. If you remember one drawing of this page, take this one.

> **More detail.**
>
> - **What to say in order**: a hundred reads for each post, copies made early, huge accounts added late, 500 numbers a feed, a cursor.
> - **Expect a follow-up on ranking**: take the 500 numbers and give each a score when the feed is read.
> - **Expect a follow-up on private posts**: check who may see a post when the page is read, because a copied number can be older than the rule.
> - **Watch** how long a post waits for its copies.
