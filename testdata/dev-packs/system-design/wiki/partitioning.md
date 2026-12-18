+++
title = "Partitioning data"
topics = ["Partitioning data"]
overview = "Split the data when one machine is not enough"
+++

When the data or the writes outgrow one database, split the rows over several, each holding a
part: a partition, or shard.

## Choosing the key

The key decides which shard holds a row. A good one spreads the rows evenly and keeps what is read
together on one shard.
