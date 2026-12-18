+++
title = "Choosing a server"
topics = ["Load balancing"]
order = 1
+++

Round robin gives each server the next request in turn. Least connections gives it to the server
with the fewest requests open, which helps when some requests take much longer than others.

## Keeping a user on one server

Hashing the user's id picks the same server every time, which keeps what that server holds in
memory useful. When servers come and go, [consistent hashing](wiki:consistent-hashing) moves as few
users as it can.
