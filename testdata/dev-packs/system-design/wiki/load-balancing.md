+++
title = "Load balancing"
topics = ["Load balancing"]
overview = "Spread the requests over many servers"
+++

A load balancer takes every request and passes it to one of several servers that can answer it.
Adding a server adds capacity, and a server that fails is taken out of the rotation.

## Health checks

The balancer asks each server, every few seconds, whether it is well. One that does not answer gets
no more requests until it does.
