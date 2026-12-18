+++
title = "Estimates"
topics = ["Requirements"]
order = 1
+++

Turn the requirements into a few numbers: requests a second, data a day, data in five years.

## Round numbers

A day has about 100,000 seconds. A million requests a day is about 10 a second; a billion is about
10,000. Round at every step: the numbers decide the design, not their last digit.

## What they decide

Whether one database is enough, whether reads need a [cache](wiki:caching), and how many servers
sit behind the [load balancer](wiki:load-balancing).
