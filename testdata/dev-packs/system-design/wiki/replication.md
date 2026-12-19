+++
title = "Replication"
topics = ["Partitioning data"]
order = 1
+++

Each shard is kept on more than one machine, so that losing one loses nothing, and reads can go to
any copy.

## Leader and followers

Writes go to the leader, which passes them on to its followers. A follower may be a little behind,
so a read from it may be out of date.
