+++
title = "Data modeling"
topics = ["Foundations"]
order = 3
+++

Data modeling decides what entities exist, how each is identified, and how they relate. In a system design interview the bar is lower than in a dedicated data modeling round: no full normalization or complete diagram is expected, only a schema that is clear, functional, and matches the requirements. Core entities from requirements usually map one to one onto tables or collections. In the high-level design step, sketch them with key fields and relationships beside the database choice, plus a note on indexing or partitioning.

## Picking a database model

Relational is the default for almost every problem. Reach for PostgreSQL unless the requirements clearly call for something else.

- **Relational (SQL)** uses tables with fixed schemas, foreign keys, and ACID transactions. A social app is users, posts, comments, likes; a shop is users, products, orders, payments. Joins answer complex questions like "posts by users I follow, newest first", though deep multi-table joins become performance traps at scale, and raising reporting-style queries in an interview draws attention to that cost. SQL scales further than its reputation suggests: read replicas, connection pooling, caching, and [sharding](wiki:sharding). Examples: PostgreSQL, MySQL, SQLite.
- **Document** stores hold JSON-like documents with flexible schemas. Pick one only when the interviewer mentions rapidly evolving schemas, deeply nested data, or records with very different shapes, such as profiles where some users have long work histories and others almost none. Related data is embedded instead of joined, so updating one embedded post rewrites the whole user document. Examples: MongoDB, Firestore.
- **Key-value** stores fetch a value by exact key and nothing more: no joins, no range scans. They mostly serve as a cache in front of a durable main database (sessions, feature flags, hot rows) rather than replacing it. The schema is flat, with data copied under several keys for different lookups. Examples: Redis, Memcached, DynamoDB.
- **Wide-column** stores are built for write-heavy workloads: telemetry, logging, IoT, event streams. Rows are keyed by a partition key and timestamp, like `(user_id, timestamp)`, and rows sharing a partition key sit together, so appends are fast and a range scan returns one user's posts in order. Time is a first-class column, modeling follows query patterns, and advanced querying is minimal. Examples: Cassandra, HBase.
- **Graph** databases store nodes and edges for relationship traversal. In interviews, avoid them: they add operational complexity for gains that rarely appear in the problem. Even Facebook keeps its social graph in MySQL. Examples: Neo4j, Amazon Neptune.

## Schema design drivers

Three factors from the requirements decide every schema choice:

- **Data volume** decides whether the data fits one store or must spread across systems. Separate stores need separate schemas and a plan for how they reference each other.
- **Access patterns** matter most. Ask what each API endpoint queries. A feed of recent posts from followed users wants denormalized data or a composite index; an analytics dashboard wants different table shapes.
- **Consistency requirements** decide how tightly coupled the data must be. Payments and inventory need strong consistency, so related rows stay in one ACID database. Feeds and like counts can be eventually consistent, which lets that data live on separate systems optimized per access pattern.

Tie the choice to a requirement: "likes can lag a few seconds, so I'll denormalize the like count onto the post row."

## Entities, keys and relationships

Each core entity becomes a table or collection with a **primary key**, ideally a stable, system-generated ID like `user_id` or `post_id` rather than business data such as an email address that can change.

```sql
users:    id (PK), username, email
posts:    id (PK), user_id (FK -> users.id), content, created_at
comments: id (PK), post_id (FK -> posts.id), user_id (FK -> users.id), content
likes:    user_id (FK -> users.id), post_id (FK -> posts.id)
```

The relationships are **one-to-many** (a user has many posts, a post has many comments), **many-to-many** (likes connect users and posts through a linking table), and **one-to-one**, which is rare and usually means the two tables should be merged.

Foreign keys enforce referential integrity, so a comment cannot point at a deleted post, but each insert or update validates them and costs write throughput; very large systems sometimes drop foreign keys and check integrity in application code. Constraints (`NOT NULL`, `UNIQUE`, `CHECK`) protect data quality, such as unique emails or positive prices, with similar write overhead. Keep names tied to the domain: users, tweets, follows.

## Normalization and denormalization

Normalization stores each fact once: a username lives only in the users table. Denormalization deliberately duplicates data to make queries cheap, copying `username` into every post row so a feed needs no join. The cost moves to writes: when a user renames themselves, every post they ever wrote must be updated, and one missed row leaves inconsistent data.

Start normalized and denormalize only where a read pattern justifies it. It fits analytics and reporting, event logs and audit trails (snapshots at a point in time), and heavily read-optimized systems such as search. Often a denormalized cache is better: keep the source of truth clean and let a cache hold precomputed joins or counts; see [caching basics](wiki:caching-basics).

## Indexing for access patterns

Indexes avoid scanning every row; most are B-trees kept in sorted order, so equality lookups, range scans, and ordered reads stay fast. Index the columns filtered or joined on most. For the schema above:

- `posts.user_id` serves `GET /users/{id}/posts`.
- `posts.created_at` loads recent posts chronologically.
- A composite index on `(user_id, created_at)` returns one user's recent posts without touching their older ones.

Each index adds write cost and storage, so tie it to a query. The mechanics are in [database indexing](wiki:database-indexing).

## Scaling and sharding

When one database is too big, shard it: separate rows across multiple database instances by a column's range or hash. The logic matches partitioning a table, except each partition lives on its own database server. Shard on the primary access pattern. If the common query is "posts by user", shard by `user_id` so one user's posts stay on one shard.

Avoid queries that routinely hit several shards and merge results; a timeline of posts from followed users gets expensive once it crosses shards. Time-range sharding is a trap: all new writes land on the latest range and heat one shard, so it suits archival and analytics more than write-heavy systems. Treat the shard key as permanent, since every query depends on it. More in [sharding](wiki:sharding).

## What to put on the board

Name the database model, list each entity's fields, mark primary and foreign keys, choose indexes for the main queries, decide where denormalization helps, and add sharding only if volume demands it. Tie each choice back to volume, access patterns, or consistency. See the [interview guide](wiki:interview-guide) for where this fits in a full session.
