+++
title = "Design a post search service"
topics = ["Case studies"]
order = 19
+++

![The word meteor leads to three posts, the most liked first, and the lists of other words are not read](visuals/search-idea.json)

People search a social network's posts by words, newest or most liked first. Finding a word is the easy half. The hard half is likes: each one can move a post.

## Functional requirements

![Three features the search must have, one to offer and three to leave out](visuals/search-scope.json)

Ask first if you may use a search engine. Here the answer is no, so we build the index by hand.

- **What we give up**: Elasticsearch cuts text into words, keeps the lists and splits them for you.
- **Two words** mean posts that have both.
- **In quotes**, the words stand side by side.

> **More detail.**
>
> - Good questions to ask: are private posts included? Does everybody get the same results? How far back?
> - This page answers: public posts only, yes, and all five years.
> - With private posts, each result needs a check of who may see it, and people can't share answers.

## Non-functional requirements

![5,000 posts, 10,000 searches and 50,000 likes a second, and 500,000 list changes if each like counts at once](visuals/search-load.json)

Writing is the bigger job. If each like changed the index at once, that would be 50 changes for each search.

- **Fresh**: a new post can be found within one minute.
- **Fast**: 200 ms for most searches, one second for rare words.
- **Complete**: every post can be found, even an old one without likes.
- **Right order**: the likes on the screen are less than a minute old.

> **More detail.**
>
> - 5,000 posts a second are 432 million a day, and 788 billion in five years. See [estimation](wiki:back-of-the-envelope).
> - The traffic and the 10 different words of an average post are assumptions. At the peak, searches reach 50,000 a second.

## Core entities

The network has the first two already. We add the third.

- **Post**: a number, an author, a text and a time. Newer posts have higher numbers.
- **Like count**: one number for each post.
- **Word list**: a word, an order, and the numbers of its posts.

> **More detail.**
>
> Such a map from words to posts is an [inverted index](wiki:database-indexing#inverted-indexes). It holds no texts, so it is small.

## API design

![A search returns 20 posts, a new post changes 4 lists, and a like changes one number](visuals/search-api.json)

People need one call. New posts and likes come from a log that the network already writes.

- **`GET /v1/search`** takes the words, an order, and a cursor for the next page.
- **`post.created`** and **`post.liked`** are entries of the log.

> **More detail.**
>
> ```text
> GET /v1/search?q=meteor&sort=likes
>   200 { "posts": [{ "id": 322, "likes": 2300, ... }, ...],
>         "next": "c_7f2" }
> ```
>
> - For the newest, the cursor is the last number shown. See [pagination](wiki:api-design#pagination-filtering-and-sorting).
> - By likes, posts move between two pages. Save the first 100 results for a few minutes, and point the cursor into them.

## High-level design

### Add a post to the index

![Elin's post is cut into words, and its number goes to the front of four lists](visuals/search-add.json)

Do the work when a post is written. A search for one word then reads one list, however many posts there are.

- **Same cut for both**: a search is cut by the same rules as a post.
- **The cost**: an average post means 10 writes, one for each word.

> **More detail.**
>
> - Many systems also cut endings, so `meteors` finds `meteor`.
> - Adding the same number twice changes nothing. So after a crash, read the last minute of the log again.
> - One job indexes all the old posts. Run it again when the rules change: build new lists beside the old ones, then switch.

### Keep two orders

![The word meteor has one list by post number and one by likes](visuals/search-orders.json)

Sorting during a search means reading every post with that word. Keep two sorted lists instead, and read only the top.

- **In Redis**, each list is a sorted set. The score is the time in one, the likes in the other.
- **From 8 likes on**, a post joins the second list. Most posts never get there.
- **The cost**: more memory, and posts that move.

> **More detail.**
>
> - If the most liked list is too short to fill a page, go on with posts from the newest list.
> - The texts of the 20 posts on the screen come from the network's own store, so a deleted post is left out.

## Deep dives

### How do you keep up with the likes?

![1,000 likes on Elin's post change her four lists three times](visuals/search-likes.json)

A counter adds up the likes every 10 seconds. It changes the lists only when a count has doubled.

- **Popular posts** gain most: between 1,000 and 2,000 likes, nothing moves.
- **In our example**, 500,000 changes a second become 12,500.
- **The cost**: a count in the lists can be as low as half of the real one.

> **More detail.**
>
> - We assume that of 100 posts, one gets 640 likes, nine get 30 and ninety get 1. Doubling from 8 turns these 1,000 likes into 7 + 9 × 2 = 25 moves, 40 times fewer.
> - Adding up alone is not enough: a post with one like a minute would still change its lists every minute.
> - The counter reads a log and writes totals, as for [ad clicks](wiki:design-ad-click-counter#count-by-the-minute).
> - Likes are also taken back, so write again when a count falls to half.

### How is the order still right?

![Elin is third in the list, and second once the real counts are read](visuals/search-exact.json)

The list only finds candidates. For the top 100, read the real counts, sort again and show 20.

- **The real count** is one number, so keeping it exact is cheap.
- **The cost**: 100 numbers to read for each search.

> **More detail.**
>
> - You can check that 100 were enough. A post outside them has less than twice the last count in the list. If number 20 on the screen has at least that many likes, nobody is missing. If not, take the next 100.

### How do you search for two words?

![Two lists share two posts, and the text shows that only one has the words side by side](visuals/search-phrase.json)

Take the posts in both lists. For words in quotes, read their texts too, as a list doesn't say where a word stood.

- **A popular pair** gets its own list, as if `meteor shower` were one word.
- **Not every pair**: that would nearly double the index.

> **More detail.**
>
> - A post number takes 8 bytes and a list stops at 10,000, so 80 KB is the most that travels.
> - Pick the pairs from the searches of the last days.
> - Or store the position of each word in the list. No text is read then, but every entry grows.

### How do you split the index?

![Split by post, a search asks 40 servers; split by word, it asks one](visuals/search-split.json)

[Split](wiki:sharding) by word. Most searches have one or two words, so they ask one or two servers of the 40.

- **The cost**: a new post goes to about 10 servers.
- **Elasticsearch** splits by post. That suits long searches: all words of a post are on one server.

> **More detail.**
>
> - Writes are 50,000 new entries and 12,500 moves a second, or about 1,600 for each server.
> - Each server has a copy. Redis copies a moment later, so read the last minute of the log again after a failover.

### How do you keep the index small?

![The newest list of today covers 50 seconds, that of meteor 2.3 days, and noctilucent is in a file](visuals/search-words.json)

Memory holds the million busiest words, with 10,000 posts in each list. That is 2 TB at most.

- **Full lists** go to files in cheap storage, such as S3: 126 TB.
- **A rare word** is read from its file, in a few tenths of a second.
- **`today` with `meteor`**: take the posts of `meteor`, and look for `today` in the texts.

> **More detail.**
>
> - How often each word is used is our assumption. Count it on real posts.
> - 2 TB is 1 million words × 2 lists × 10,000 posts × 100 bytes. The 100 bytes are a guess to measure. A file needs 16 bytes for a number and its likes: 788 billion posts × 10 words × 16 bytes.
> - New posts go to memory first, even for a rare word: 0.4 TB a day at most. Each night they move to files, which are merged later as in an [LSM tree](wiki:database-indexing#lsm-trees).
> - `noctilucent` is in 788 posts: 13 KB.
> - If two lists share too few posts, read the full ones, which is slower.

### How do you save answers and stay fresh?

![Elin's post is found after 34 seconds, once a saved answer has ended](visuals/search-fresh.json)

Everybody gets the same results, so one answer serves many people. Keep it for 30 seconds, and a new post is still found within the minute.

- **On a busy night**, the list of `meteor` is read about twice a minute.
- **The promise**: 5 seconds to index and 30 for the answer leave 25 to spare.

> **More detail.**
>
> - We assume that seven searches in ten find a saved answer. Then 15,000 of 50,000 reach the index at the peak. Measure the real share.
> - Watch how far the indexer is behind the log.
> - `Lake meteor` and `meteor lake` can share an answer. In quotes, the order of the words counts.
> - When an answer ends, let one search make the new one. See [cache stampede](wiki:caching-basics#cache-stampede).

### The whole design

![The final design: posts and likes go through a log into the index, and searches read saved answers first](visuals/search-design.json)

Writing and searching meet only in the index, so a flood of likes slows nobody.

> **More detail.**
>
> - **What to say in order**: a list for each word, two orders, changes only when likes double, real counts at the end, a split by word, files for the rest.
> - **Expect a follow-up on lost memory**: build the lists again from the files and the last days of the log.
> - **Expect a follow-up on typing mistakes**: look for the nearest known word before the search.
