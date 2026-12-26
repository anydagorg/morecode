+++
title = "Advanced graphs"
topics = ["Advanced Graphs"]
overview = "The cheapest route through"
problems = [
  "network-delay-time",
  "min-cost-to-connect-all-points",
  "cheapest-flights-within-k-stops",
  "alien-dictionary",
  "reconstruct-itinerary",
  "swim-in-rising-water",
]
+++

Here the edges have a cost, and the fewest steps are no longer the cheapest way. What "cheapest"
means depends on the question.

## What does your problem ask?

![One graph with costs, and the answer of each technique in it](visuals/routes-which-question.json)

- The cheapest, fastest or safest way from one node to the others:
  [Cheapest route](wiki:cheapest-route)
- The lowest total that joins everything:
  [Connect everything cheaply](wiki:connect-everything-cheaply)
- The cheapest way with at most `k` stops, or with costs below 0: [Limited stops](wiki:limited-stops)
- An order hidden in clues, such as an unknown alphabet:
  [Topological order](wiki:topological-order#when-the-order-is-hidden)
- A trip that uses every edge exactly once: see "Use every ticket once" below.

> **More detail.**
>
> If every step costs the same, a plain queue is simpler and faster: see
> [Fewest steps](wiki:fewest-steps).
>
> Joining all five costs 9 in total, but those edges are not the cheapest way to `e`. Along them,
> `a` to `e` costs 9 as well, and the cheapest way costs 8.

## In the code

A graph with costs is a dictionary from an edge to its cost. These are the three answers of the
picture:

```python example
from itertools import pairwise

costs = {"ab": 2, "ac": 3, "bc": 2, "bd": 7, "cd": 4, "ce": 6, "de": 1}


def cost_of(route: str) -> int:
    return sum(costs[a + b] for a, b in pairwise(route))


cost_of("acde")  # 8: the cheapest from a to e
cost_of("ace")  # 9: the cheapest with one stop at most
sum(costs[edge] for edge in ["de", "ab", "bc", "cd"])  # 9: joins all
```

## Use every ticket once

Walk on until you are stuck. That node is the end of the trip, so write it down. Then step back to
the last node that still has an unused ticket, and go on from there. The trip comes out back to
front.

> **More detail.**
>
> ```python
> def every_edge_once(tickets: dict[str, list[str]], start: str) -> list[str]:
>     """`tickets[place]` lists where one can go from there. It is emptied."""
>     path, trip = [start], []
>     while path:
>         if tickets.get(path[-1]):
>             path.append(tickets[path[-1]].pop())
>         else:
>             trip.append(path.pop())  # stuck: last of what is left
>     return trip[::-1]
> ```
>
> Two tickets from `a` and one back:
>
> ```python example
> tickets = {"a": ["b", "c"], "b": ["a"]}
> every_edge_once(tickets, "a")  # ["a", "b", "a", "c"]
> ```
>
> It went to `c` first and got stuck there, so `c` is the end of the trip.
>
> It works when such a trip exists, which the problem promises. Simply taking the first ticket each
> time can get stuck too early, with tickets left over.

## Cost

With V nodes and E edges:

- The cheapest routes, with a heap: **O(E log V) time**.
- Connecting everything, with the edges sorted: **O(E log E)**.
- At most `k` stops: **O(k × E)**. A trip over every edge: **O(E)**.
