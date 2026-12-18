+++
title = "Consistent hashing"
topics = ["Partitioning data"]
order = 2
+++

Place the shards and the keys on a ring by their hash; a key belongs to the next shard round the
ring. Adding a shard moves only the keys between it and the one before.

## Virtual nodes

Give each shard many places on the ring, so that the keys spread evenly and a shard that leaves
hands its keys to many others rather than to one.
