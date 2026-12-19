+++
title = "Database indexing"
topics = ["Foundations"]
order = 4
+++

A table is stored on disk as a heap file: rows written one after another in no particular order. To find a user by email, the database has to read every page of that file until it hits the row. An **index** is a separate structure that maps values to row locations, so the database can jump straight to the pages it needs.

## Why indexes exist

Data lives on disk in fixed-size pages (commonly 8 KB), and a query can only process pages once they are loaded into memory. Without an index, a lookup by a non-key column runs a **sequential scan**: it loads every page and checks every row. On a table with millions of rows, that is millions of page reads for one record.

Pages are cheap to read one after another, but random reads are slower, on SSDs as well as hard disks. An index reduces the number of pages read to a handful. A B-tree lookup for `id = 350` might touch three pages: the root, one internal node and a leaf.

## What an index costs

Indexes are not free.

- **Disk space.** Every index stores its own copy of the indexed values plus pointers, sometimes nearly as much space as the table itself.
- **Write cost.** Every insert, update or delete on a row must also update each index on the table. With several indexes, one write becomes several writes. This is write amplification.
- **Tables that do not need one.** On a table of a few hundred rows, a sequential scan is fast enough, and maintaining an index can cost more than it saves. On a write-heavy table with rare reads, such as an append-only logging table, indexes add overhead for little benefit.

Modern databases manage memory well with buffer pools, so the memory impact of extra indexes is smaller than it looks. The rule still holds: monitor which indexes are used and drop the ones that are not.

## B-trees

The **B-tree** is the default index in most databases, including PostgreSQL, MySQL (InnoDB) and MongoDB (as a B+ tree variant). It is a self-balancing search tree where each node holds an ordered array of keys and pointers, with hundreds of children per node in practice. All leaves sit at the same depth, keys in a node are sorted, and a node with `k` keys has `k + 1` children.

Nodes are sized to fit one disk page, which keeps the tree shallow and I/O low. Because the keys stay sorted, a B-tree handles equality (`email = 'x'`), ranges (`age > 25`) and `ORDER BY` well, and its height stays predictable as data grows. PostgreSQL creates B-tree indexes automatically for primary keys and `UNIQUE` constraints.

## LSM trees

A **log-structured merge tree** trades read speed for write throughput. Writes go into an in-memory sorted buffer called a **memtable**, backed by an append-only log for durability. When the memtable fills up, it is flushed to disk as an immutable, sorted **SSTable**. A background **compaction** process merges SSTables and discards overwritten or deleted values.

Writes are sequential and fast, which suits write-heavy workloads such as metrics ingestion or event logging. The cost is on the read side: a lookup checks the memtable and may have to search several SSTables, which is read amplification. Bloom filters (which rule out files that cannot contain the key) and compaction keep that cost under control. Common examples include RocksDB, LevelDB and the wide-column stores Cassandra and HBase.

## Hash indexes

A **hash index** runs the key through a hash function to find its bucket. That gives O(1) lookups for equality, and nothing else: it cannot answer range queries or sort results. Hash tables are the natural index for in-memory lookups such as caches, and some databases offer a hash index type for exact-match columns. When a column needs ranges or ordering, use a B-tree.

## Geospatial indexes

Location queries ("restaurants within 2 km of this point") do not fit a plain B-tree on latitude and longitude. Three common approaches turn 2D space into something searchable:

- **Geohash.** Encodes latitude and longitude into a string; points near each other share a prefix, so a bounding box becomes a prefix range.
- **Quadtree.** Recursively splits space into four quadrants, subdividing only regions that hold points.
- **R-tree.** Groups nearby objects by bounding rectangles, used by spatial databases such as PostGIS.

## Inverted indexes

An **inverted index** maps each word or term to the list of documents that contain it, plus positions. Full-text search uses it to find matching rows quickly, and search engines are built around it. A leading-wildcard pattern like `LIKE '%term%'` cannot use a normal B-tree, since the prefix is unknown.

## Composite indexes

A **composite index** covers several columns in one structure, such as `(user_id, created_at)`. Column order matters. The index can serve queries that filter on a leftmost prefix: `user_id` alone, or `user_id` plus a range on `created_at`. It cannot efficiently serve a query on `created_at` alone. Put equality columns first and the range or sort column last.

A **covering index** includes every column a query needs, so the database answers from the index alone without fetching the table row (an index-only scan in PostgreSQL). That speeds up reads at the cost of a larger index and more work on writes.

## Practical rules

- Index the columns that appear most often in filters, joins and `ORDER BY`; index the columns filtered or joined with the most, as in [data modeling](wiki:data-modeling).
- Prefer composite indexes over several single-column indexes when queries filter on the same columns together.
- Check the query plan (`EXPLAIN` in PostgreSQL) to confirm an index is actually used.
- Avoid unused indexes and re-check index usage on small or write-heavy tables.
- Indexes cut the pages a database must read; [caching](wiki:caching-basics) cuts database load further, and on a [sharded](wiki:sharding) table each shard keeps its own indexes for its local queries.
