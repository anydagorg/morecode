+++
title = "Database indexing"
topics = ["Foundations"]
order = 4
+++

![A lookup of id 350 reads 125,000 pages without an index, and three with one](visuals/index-lookup.json)

An **index** is a separate structure that says where each value is stored. The database jumps to the few pages it needs, and does not read the whole table.

## Why indexes exist

A table is a **heap file**: rows written one after another, in no particular order. To find a user by email, the database has to read until it meets the row.

- **Page**: data is read from disk in blocks of a fixed size, commonly 8 KB.
- **Sequential scan**: with no index, every page is loaded and every row is checked.
- **B-tree lookup**: three pages for `id = 350`, which are the root, one internal node and a leaf.

> **More detail.**
>
> - A query can only work on a page once it is in memory, so the number of pages read decides the time.
> - The picture has 10 million rows of about 100 bytes, 80 to a page. A lookup by a column with no index loads all those pages for one record.
> - Pages are cheap to read one after another. Random reads are slower, on SSDs as well as hard disks, so an index has to bring the number down to a handful.
> - After the leaf, fetching the row itself is one more read, unless the index already holds every column the query needs.

## What an index costs

![One insert into a table with three indexes becomes four writes](visuals/index-writes.json)

Each index makes some reads faster and every insert slower. Add the ones your queries need, and no others.

- **Write amplification**: one write becomes several, one more for each index.
- **Disk space**: an index can take nearly as much room as the table.
- **Small tables**: with a few hundred rows, a full scan is fast enough.
- **Write-heavy tables**: a log that is rarely read gains little from an index.

> **More detail.**
>
> - Updates and deletes have to keep the indexes right too.
> - Every index stores its own copy of the indexed values, plus pointers to the rows.
> - On a small table, keeping an index up to date can cost more than it saves. An append-only logging table is the usual write-heavy example.
> - Databases manage memory well with buffer pools, so extra indexes cost less memory than it seems. The rule still holds: monitor which indexes are used, and drop the others.

## B-trees

![A B-tree finds every age over 25: down to one leaf, then along the leaves](visuals/index-btree-range.json)

The **B-tree** is the default index in most databases. Its keys stay sorted, so one index serves single values, ranges and sorting.

- **Equality**: `email = 'x'`.
- **Ranges**: `age > 25`.
- **Order**: `ORDER BY age` reads the leaves from one end to the other.
- **Shallow**: a node has hundreds of children, so a few levels hold millions of rows.

> **More detail.**
>
> - PostgreSQL, MySQL (InnoDB) and MongoDB (as a B+ tree variant) all use it by default.
> - It is a self-balancing search tree. Each node holds a sorted array of keys and pointers, and a node with `k` keys has `k + 1` children.
> - All leaves are at the same depth, so the height stays predictable as the data grows.
> - A node is sized to fit one disk page, which keeps the tree shallow and the I/O low.
> - PostgreSQL creates a B-tree by itself for a primary key and for a `UNIQUE` constraint.

## LSM trees

![A value goes to the log and the memtable, then to an SSTable, and compaction merges the files](visuals/index-lsm.json)

A **log-structured merge tree** gives up some read speed for very fast writes. It suits data that pours in, such as metrics and event logs.

- **Memtable**: a sorted buffer in memory. An append-only log on disk makes it durable.
- **SSTable**: a sorted file on disk that never changes.
- **Compaction**: merges files in the background, and drops overwritten or deleted values.
- **Read amplification**: one lookup may have to search several files.

> **More detail.**
>
> - Writes are fast because they are sequential: the log only grows, and a full memtable is flushed in one go.
> - A Bloom filter rules out the files that cannot contain the key. With compaction, it keeps the cost of reads under control.
> - Examples are RocksDB, LevelDB, and the wide-column stores Cassandra and HBase. A [column store](wiki:row-vs-column-storage) is something else: it is made for sums over many rows.

## Hash indexes

![A hash index finds one age in one bucket, and has to read every bucket for a range](visuals/index-hash.json)

A **hash index** is made for exact matches and nothing else. When a column needs ranges or an order, use a B-tree.

- **Fast**: a lookup is O(1), however many rows there are.
- **No ranges and no sorting**: the hash scatters values that were neighbours.
- **In memory**: hash tables are the natural index for caches.

> **More detail.**
>
> The key goes through a hash function, which gives its bucket. Some databases offer a hash index type for columns that are only matched exactly.

## Geospatial indexes

![The same eight restaurants under a geohash grid, a quadtree and an R-tree](visuals/index-map.json)

"Restaurants within 2 km of this point" asks about two directions at once. A plain B-tree on latitude and longitude does not fit, so the map is cut into pieces.

- **Geohash**: a place becomes a string, and places near each other share a prefix.
- **Quadtree**: space is split into four, again and again, only where there are points.
- **R-tree**: objects close to each other are grouped in a bounding rectangle.

> **More detail.**
>
> - A geohash encodes latitude and longitude together. A box on the map becomes a range of prefixes, which a B-tree can search.
> - Two places on either side of a cell's edge can have different prefixes, so a search looks in the cells around it too.
> - Spatial databases such as PostGIS use R-trees.

## Inverted indexes

![An inverted index: each word, and the documents that hold it](visuals/index-words.json)

An **inverted index** goes from a word to the documents that contain it. Full-text search uses it, and search engines are built around it.

- **What it stores**: for each word or term, its documents and its positions in them.
- **`LIKE '%term%'`** cannot use a normal B-tree, since the start of the text is unknown.

## Composite indexes

![Which questions an index on user_id and created_at can answer](visuals/index-composite.json)

A **composite index** covers several columns, such as `(user_id, created_at)`, and their order matters. Put the columns you match exactly first, and the range or sort column last.

- **`user_id` alone**: served.
- **`user_id` and a range on `created_at`**: served.
- **`created_at` alone**: not served efficiently.

> **More detail.**
>
> - The rule is called the leftmost prefix: an index serves queries that filter on its first column, or on its first few.
> - A **covering index** includes every column a query needs. The database answers from the index alone and never fetches the row, which PostgreSQL calls an index-only scan.
> - Covering makes reads faster. The index is larger, and writes do more work.

## Practical rules

Start from the queries you run most, and check that each index earns its place.

- Index the columns used most in filters, joins and `ORDER BY`.
- Prefer one composite index when queries filter on the same columns together.
- Check the query plan (`EXPLAIN` in PostgreSQL) to confirm that an index is used.
- Drop unused indexes, and check again on small or write-heavy tables.

> **More detail.**
>
> - [Data modeling](wiki:data-modeling) starts from the same question: which columns are filtered or joined the most.
> - One composite index then does the work of several single-column ones.
> - Indexes cut the pages a database must read. [Caching](wiki:caching-basics) cuts its load further.
> - On a [sharded](wiki:sharding) table, each shard keeps its own indexes for its local queries.
