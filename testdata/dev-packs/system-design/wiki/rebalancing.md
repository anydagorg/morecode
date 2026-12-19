+++
title = "Rebalancing"
topics = ["Partitioning data"]
order = 3
+++

When shards are added or one grows too hot, rows move between them while the system keeps
answering.

## Many small partitions

Split the data into many more partitions than machines from the start, and move whole partitions.
Nothing is split again, and a move is a copy of a few files.
