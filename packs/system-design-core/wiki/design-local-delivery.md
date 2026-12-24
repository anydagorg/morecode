+++
title = "Design a local delivery service"
topics = ["Case studies"]
order = 3
+++

![Lea orders at 19:10, a shop packs for 15 minutes, a rider drives for 12, and it arrives at 19:37](visuals/local-hour.json)

Services like Gopuff bring everyday goods to your door within the hour. They pack them in small local warehouses, called shops on this page. The hard part is to promise only what is near enough, and to promise each thing once.

## Functional requirements

![Two features to build and four to leave out](visuals/local-scope.json)

Customers see what can reach them, and order it. Both depend on where they are, so every call starts from an address.

- **What can come**: only goods in shops that can deliver within the hour.
- **Several items at once**: the order takes all of them, or none.
- **Ask about split orders**: may one order come from two shops?

> **More detail.**
>
> - This page answers: one shop if any has it all, and two deliveries if none does.
> - All or none fits a party: candles without a cake help nobody.

## Non-functional requirements

![170 orders a second against 17,000 looks at the evening peak](visuals/local-load.json)

Many people look and few buy. A look may be a little out of date, and an order may not.

- **Orders are exact**: the same pack is never sold twice.
- **Looks are fast**: under 200 ms, on every page of the app.
- **Looks stay up**: an old count is better than an empty screen.
- **Size**: 3,000 shops, 5,000 products in each, 3M orders a day.

> **More detail.**
>
> - 3M orders a day are 35 a second on average. Evenings bring five times that. See [estimation](wiki:back-of-the-envelope).
> - The 100 looks for each order are an assumption: one visitor in ten buys, and each opens ten pages.
> - Orders choose consistency and looks choose availability. See the [CAP theorem](wiki:cap-theorem#different-choices-for-different-features).

## Core entities

![A products table with one row for candles, and a stock table with a row for each shop that has them](visuals/local-stock.json)

Keep the product apart from its stock. "Candles" is one row for the whole country. "Mill Lane has one pack" is another, and orders change only that kind.

- **Product**: name, price and picture.
- **Shop**: its place on the map.
- **Stock**: how many of one product one shop has.
- **Order**: who, where to, which shop, and the items with their prices.

> **More detail.**
>
> - The key of a stock row is the shop and the product together, so a shop's counts are [found without a scan](wiki:database-indexing#composite-indexes).
> - 15 million stock rows at 100 bytes are 1.5 GB. That is small. What grows is the list of orders.
> - Copy the price into the order. A new price must not change an old receipt.

## API design

![GET takes an address and returns products with counts; POST takes an address and items](visuals/local-api.json)

There is one call for each feature. The app sends an address and never a shop, because the server decides which shops count.

- **`GET /v1/products`** lists what can come to the address, a page at a time.
- **`POST /v1/orders`** takes the whole basket, or fails.
- **`409 Conflict`**: something ran out. The answer names it.

> **More detail.**
>
> ```text
> GET /v1/products?address=a71&cursor=...
>   200 { "products": [{ "id": "cake-mix", "left": 11 }], "next": "..." }
>
> POST /v1/orders          Idempotency-Key: 7c1e...
>   { "address": "a71", "items": [{ "id": "candles", "count": 1 }] }
>   201 { "order": 5120, "by": "20:10" }
>   409 { "missing": ["candles"] }
> ```
>
> - A phone that loses its signal sends the order again. The [idempotency key](wiki:api-design#methods-and-idempotency) makes sure Lea doesn't get two cakes.
> - The server checks that the address belongs to the person who is logged in.

## High-level design

### See what can come

![The server finds three shops near Lea, reads their stock and adds it up to 11](visuals/local-look.json)

What Lea sees is a sum. Find the near shops first and add up their stock after, so the database reads three shops and leaves 2,997 alone.

### Place an order

![Three counts go down and the order is written, then everything is committed at once](visuals/local-order.json)

The server picks the closest shop that has the whole basket. Then it lowers the counts and writes the order in one database **transaction**, a group of changes that all happen or all don't.

- **If one item is missing**, the database undoes the others, and Lea is told which one.
- **The server picks the shop again** at this moment, as what Lea saw may be old.

### A lock or a transaction

![A crash leaves half an order behind with a lock, and nothing with a transaction](visuals/local-lock.json)

Keep orders and stock in one database and let it do the locking. A lock in another system, such as Redis, keeps others out, but can't undo what you already wrote.

> **More detail.**
>
> - A lock in Redis has a time limit. A server that pauses for longer still thinks it holds the lock, while another has it too.
> - The price of one database: orders and stock share its limits, and have to be split together.
> - Never wait for a payment company inside the transaction. Hold the goods for a few minutes, take the money, then confirm or put them back.

## Deep dives

### How do you find the shops near enough?

![Four shops are near on the map, but the road to Harbour goes round the river and takes 55 minutes](visuals/local-river.json)

A straight line is cheap and removes nearly every shop. Driving time is the real answer but slow to get, so ask for it only for the few that remain.

- **The circle must be generous**: 45 minutes at 40 km/h is 30 km, so no good shop is lost.
- **Remember the answer**: an address doesn't move. Keep its list of shops for ten minutes.
- **The catch**: the list ignores a traffic jam that began a minute ago.

> **More detail.**
>
> - 3,000 shops fit in each server's memory, and checking them all is quick. For millions of places, use a [geospatial index](wiki:database-indexing#geospatial-indexes).
> - Driving times come from a paid map service or your own routing server, such as OSRM. One request can cover several shops.
> - Read the terms before you store answers. In December 2026, Google's terms for its Routes API allow keeping coordinates for 30 days, and don't list driving times.
> - If the map service is down, use the last list, or a much smaller circle.

### How do you stop two people buying the last one?

![Lea and Tom both see one pack left; when check and write are one step, only Lea gets it](visuals/local-last.json)

Ask the database to lower the count only if enough is left, in one statement. The second buyer waits for the first, then gets a clear no.

- **The wait is short**: only until the first order commits.
- **Take items in a fixed order**, such as by product number, or two baskets can block each other.
- **A last guard**: a rule on the table that no count goes below 0.

> **More detail.**
>
> ```sql
> UPDATE stock SET count = count - 1
> WHERE shop_id = 812 AND product_id = 40 AND count >= 1;
> -- 1 row changed: go on. 0 rows: roll back the whole order.
> ```
>
> - Postgres makes the second `UPDATE` wait, then checks the `WHERE` again on the new row. This works at its default level, Read Committed.
> - At the level `SERIALIZABLE`, reading first and writing later is safe too. One of two orders that clash gets an error, and has to run again.
> - Two baskets that block each other are a **deadlock**. Postgres notices, and stops one of them.
> - A shop gets about 1,000 orders a day, so the queue for a row is short.

### How do you serve 17,000 looks a second?

![15,300 looks stop at the cache, 1,700 reach the copies, and 170 orders go to the main database](visuals/local-reads.json)

Let looks read a copy, and let orders read the truth. With an old count, Lea may hear "sold out" when she orders, but nothing is sold twice.

- **One [cache](wiki:caching-basics) entry for each shop**, so all its neighbours share it.
- **30 seconds**, then it is read again from a copy of the database.
- **Orders skip both** and go to the main database.

> **More detail.**
>
> - With no cache, 17,000 looks at 20 products in 3 shops read about a million stock rows a second.
> - A read copy in Postgres is usually less than a second behind.
> - When an entry ends, one request fills it and the others wait. See [cache stampede](wiki:caching-basics#cache-stampede).

### How do you split the data?

![Split by product, Lea's basket needs two databases; split by region, it needs one](visuals/local-regions.json)

Split by region. An order only touches shops near one address, so it stays in one database and one transaction.

- **Not on the first day**: one database can take 170 orders a second.
- **Why later**: orders add about 1.1 TB a year, and a failure then stops one region in 20.
- **The catch**: big cities are busier, so some regions need bigger machines.

> **More detail.**
>
> - 3M orders a day at 1 KB each are 1.1 TB a year. Moving old orders to cheap storage puts off the split.
> - Splitting by order number is even, but puts an order and its stock on different machines. See [choosing a shard key](wiki:sharding#choosing-a-shard-key).
> - Near a border, some shops belong to the next region. A look can ask both databases. An order takes all its items from one side.

### The whole design

![The final design: looks go to the cache, orders go to the main database of the region](visuals/local-design.json)

Looks and orders share one thing, the list of shops near an address. After that they part: looks want speed, and orders want the truth.

> **More detail.**
>
> - **What to say in order**: stock is per shop, near means driving time, one transaction for an order, copies for the looks.
> - **Expect a follow-up on riders**: accept an order only if a rider is free in time.
> - **Expect a follow-up on wrong counts**: when a packer finds an empty shelf, correct the count and offer a refund.
> - **If the cache goes down**, the copies get ten times their usual looks. Have enough of them, or show fewer products.
