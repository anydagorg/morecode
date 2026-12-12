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

![One graph with costs, and three different cheapest answers](visuals/three-routes.json)

## What does your problem ask?

- The cheapest, fastest or safest way from one node to the others:
  [Cheapest route](wiki:cheapest-route)
- The lowest total that joins everything: [Connect everything cheaply](wiki:connect-everything-cheaply)
- The cheapest way with at most `k` stops, or with costs below 0: [Limited stops](wiki:limited-stops)
- An order you have to work out from clues, such as an unknown alphabet:
  [Topological order](wiki:topological-order#when-the-order-is-hidden)
- A trip that uses every edge exactly once: see below.

If every step costs the same, a plain queue is simpler and faster: see
[Fewest steps](wiki:fewest-steps).

## Use every ticket once

Walk on until you are stuck. That node is the end of the trip, so write it down. Then step back to
the last node that still has an unused ticket, and go on from there. The trip comes out back to
front.

```python
def every_edge_once(tickets: dict[str, list[str]], start: str) -> list[str]:
    """`tickets[place]` lists where one can go from there. It is emptied."""
    path, trip = [start], []
    while path:
        if tickets.get(path[-1]):
            path.append(tickets[path[-1]].pop())
        else:
            trip.append(path.pop())  # stuck: last of what is left
    return trip[::-1]
```

It works when such a trip exists, which the problem promises. Simply taking the first ticket each
time can get stuck too early, with tickets left over.

## Cost

With V nodes and E edges, the cheapest routes take O(E log V) time with a heap. Sorting the edges to
connect everything takes O(E log E). A limit of `k` stops takes O(k × E), and a trip over every edge
O(E).
