+++
title = "Limited stops"
topics = ["Advanced Graphs"]
order = 3
problems = ["cheapest-flights-within-k-stops"]
+++

Work in rounds. After the first, you know the cheapest way to each place with one flight, after the
second with two. Each round builds only on the round before.

![The lowest cost to five places with no flight, one and two](visuals/flights-by-round.json)

## Why a round adds one flight

![The places reached after one round, and after two](visuals/routes-one-flight-more.json)

A round tries each flight once: the cost up to where it starts, from the round **before**, plus its
price. So no way becomes more than one flight longer. That is **O(k × E) time** for k rounds over E
flights, and O(V) space.

> **More detail.**
>
> The space is O(V) because only two rows are needed at a time.

## Why not the cheapest route?

![Two ways from a to e: one with fewer flights, one with a lower cost](visuals/five-flights.json)

[Cheapest route](wiki:cheapest-route) keeps one cost for each place and forgets the number of
flights. Here it ends at 8, which is one stop too many. With a limit, a dearer way with fewer
flights can be the one you need.

## Use it when

- There is a limit on the number of steps: "at most `k` stops".
- Costs can be below 0. Nothing here depends on their sign.
- You need the cheapest way for each number of steps: every round gives one more.

> **More detail.**
>
> Without a limit, and with no cost below 0, [Cheapest route](wiki:cheapest-route) is faster. If only
> the number of steps counts, see [Fewest steps](wiki:fewest-steps).

## Template

A place that can't be reached yet is not in the dictionary. The animation shows it as ∞.

```python
from math import inf


def cheapest_within(flights, start, rounds: int) -> dict:
    """The lowest cost to each place with at most `rounds` flights."""
    best = {start: 0}
    for _ in range(rounds):
        before = best.copy()  # this round must not build on itself
        for a, b, cost in flights:
            if a in before and before[a] + cost < best.get(b, inf):
                best[b] = before[a] + cost
        if best == before:
            break  # one more flight helps nobody
    return best
```

The flights of the animation, with one stop and with two:

```python example
flights = [("a", "b", 2), ("a", "c", 3), ("b", "c", 2), ("b", "d", 7)]
flights += [("c", "d", 4), ("c", "e", 6), ("d", "e", 1)]

cheapest_within(flights, "a", 2)["e"]  # 9: by c
cheapest_within(flights, "a", 3)["e"]  # 8: by c and d
```

> **More detail.**
>
> With n places and no limit, n − 1 rounds are enough, as a cheapest way never visits a place twice.
> That is the *Bellman-Ford* algorithm.
>
> If a round after those n − 1 still finds something cheaper, there is a circle whose costs add up to
> less than 0.

## Common mistakes

![The cost of e read from the row being filled, and from the row above](visuals/routes-same-row.json)

- Mixing up stops and flights. One stop is two flights: at most `k` stops are `k + 1` flights.
- Beginning a round with an empty row. Places reached earlier would be lost.
- Giving back ∞ when there is no way. Problems usually ask for −1.
