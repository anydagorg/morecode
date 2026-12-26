+++
title = "Data modeling"
topics = ["Foundations"]
order = 3
+++

![Two posts hold the id of user 42, which joins them to that user's row](visuals/model-keys.json)

Data modeling decides what entities exist, how each is identified, and how they relate. In an interview, a clear schema that works and meets the requirements is enough.

> **More detail.**
>
> - The bar is lower than in a dedicated data modeling round: no full normalization and no complete diagram.
> - Core entities from the requirements usually map one to one onto tables or collections.
> - In the high-level design step, sketch them with key fields and relationships beside the database choice. Add a note on indexing or partitioning.

## Picking a database model

![Five database models: relational, document, key-value, wide-column and graph](visuals/model-databases.json)

Relational is the default for almost every problem. Reach for PostgreSQL unless the requirements clearly call for something else.

- **Document**: only for fast-changing schemas, deep nesting, or records with very different shapes.
- **Key-value**: mostly a cache in front of a durable main database.
- **Wide-column**: for many writes, such as telemetry, logging, IoT and event streams.
- **Graph**: avoid it in interviews. Even Facebook keeps its social graph in MySQL.

> **More detail.**
>
> | Model | How it works | Examples |
> |---|---|---|
> | Relational (SQL) | tables with fixed schemas, foreign keys, ACID transactions | PostgreSQL, MySQL, SQLite |
> | Document | JSON-like documents with flexible schemas | MongoDB, Firestore |
> | Key-value | a value by its exact key and nothing more: no joins, no range scans | Redis, Memcached, DynamoDB |
> | Wide-column | rows keyed by a partition key and a timestamp, like `(user_id, timestamp)` | Cassandra, HBase |
> | Graph | nodes and edges, to follow relationships | Neo4j, Amazon Neptune |
>
> - **Relational**: a social app is users, posts, comments, likes. A shop is users, products, orders, payments.
> - Joins answer complex questions like "posts by users I follow, newest first". Deep joins over many tables become performance traps at scale. Raising reporting-style queries in an interview draws attention to that cost.
> - SQL scales further than its reputation suggests: read replicas, connection pooling, caching, and [sharding](wiki:sharding).
> - **Document**: pick one only when the interviewer mentions such data. An example is profiles where some users have long work histories and others almost none.
> - Related data is embedded in place of a join, so updating one embedded post rewrites the whole user document.
> - **Key-value**: it holds sessions, feature flags and hot rows, and rarely replaces the main database. The schema is flat, with data copied under several keys for different lookups.
> - **Wide-column**: rows with the same partition key sit together. Appends are fast, and a range scan returns one user's posts in order.
> - Time is a first-class column there. Modeling follows query patterns, and advanced querying is minimal.
> - **Graph**: it adds operational complexity for gains that rarely appear in the problem.

## Schema design drivers

Three factors from the requirements decide every schema choice. Access patterns matter most, so ask what each API endpoint queries.

- **Data volume**: does it fit one store, or must it spread across systems?
- **Access patterns**: a feed and an analytics dashboard want different table shapes.
- **Consistency**: payments and inventory need it strong. Feeds and like counts can lag.

> **More detail.**
>
> - Separate stores need separate schemas, and a plan for how they reference each other.
> - A feed of recent posts from followed users wants denormalized data or a composite index.
> - Consistency requirements decide how tightly coupled the data must be. With strong consistency, related rows stay in one ACID database.
> - Eventually consistent data can live on separate systems, each optimized for its access pattern.
> - Tie the choice to a requirement: "likes can lag a few seconds, so I'll denormalize the like count onto the post row."

## Entities, keys and relationships

```sql
users:    id (PK), username, email
posts:    id (PK), user_id (FK -> users.id), content, created_at
comments: id (PK), post_id (FK -> posts.id), user_id (FK -> users.id), content
likes:    user_id (FK -> users.id), post_id (FK -> posts.id)
```

Each core entity becomes a table or collection with a **primary key** (PK). A **foreign key** (FK) holds the primary key of a row in another table.

- **Primary key**: a stable ID the system makes, such as `user_id` or `post_id`.
- **One-to-many**: a user has many posts, and a post has many comments.
- **Many-to-many**: likes connect users and posts through a linking table.
- **One-to-one**: rare. It usually means the two tables should be merged.

> **More detail.**
>
> - Business data makes a poor primary key: an email address can change.
> - Foreign keys enforce referential integrity: a comment cannot point at a deleted post.
> - Each insert or update validates them, which costs write throughput. Very large systems sometimes drop foreign keys and check integrity in application code.
> - Constraints (`NOT NULL`, `UNIQUE`, `CHECK`) protect data quality, such as unique emails or positive prices. Their write overhead is similar.
> - Keep names tied to the domain: users, tweets, follows.

## Normalization and denormalization

![A user changes their name: one write when it is stored once, four when every post has a copy](visuals/model-rename.json)

Normalization stores each fact once. Denormalization copies data on purpose to make reads cheap, and the cost moves to writes.

- **Start normalized.** Denormalize only where a read pattern justifies it.
- **It fits** [analytics](wiki:grain-and-star-schema), event logs, and systems built for heavy reads such as search.
- **Often a cache is better**: the source of truth stays clean. See [caching basics](wiki:caching-basics).

> **More detail.**
>
> - A normalized username lives only in the users table. A denormalized one is in every post row too, so a feed needs no join.
> - A rename must update every post the user ever wrote. One missed row leaves inconsistent data.
> - Denormalized data also fits reporting, and audit trails, which are snapshots at a point in time.
> - A denormalized cache can hold precomputed joins or counts.

## Indexing for access patterns

![The two newest posts of user 42: eight rows read with no index, two with one](visuals/model-index.json)

An index finds rows without scanning them all. Index the columns you filter or join on most.

- **`posts.user_id`** serves `GET /users/{id}/posts`.
- **`posts.created_at`** loads recent posts in time order.
- **`(user_id, created_at)`**, a composite index, returns one user's recent posts.
- **The price**: each index adds write cost and storage, so tie it to a query.

> **More detail.**
>
> - Most indexes are B-trees kept in sorted order, so equality lookups, range scans and ordered reads stay fast.
> - The composite index never touches that user's older posts.
> - The mechanics are in [database indexing](wiki:database-indexing).

## Scaling and sharding

![New posts spread over three shards when split by user, and all land on one when split by date](visuals/model-shards.json)

When one database is too big, shard it: put its rows on several servers. Shard on the primary access pattern, so that the common query stays on one shard.

- **"Posts by user"** is the common query? Shard by `user_id`.
- **Time ranges are a trap**: all new writes land on the latest range and heat one shard.
- **Avoid queries that routinely hit several shards** and merge the results.
- **The shard key is permanent**: every query depends on it.

> **More detail.**
>
> - Rows are separated by a column's range or hash. The logic matches partitioning a table, except each partition lives on its own database server.
> - A timeline of posts from followed users gets expensive once it crosses shards.
> - Time-range sharding suits archival and analytics more than write-heavy systems.
> - More in [sharding](wiki:sharding).

## What to put on the board

![Six things to put on the board, in order](visuals/model-board.json)

Tie each choice back to volume, access patterns, or consistency.

- **Name** the database model and list each entity's fields.
- **Mark** primary and foreign keys, and choose indexes for the main queries.
- **Decide** where denormalization helps. Add sharding only if volume demands it.

> **More detail.**
>
> See the [interview guide](wiki:interview-guide) for where this fits in a full session.
