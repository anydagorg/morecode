+++
title = "Limited stops"
topics = ["Advanced Graphs"]
order = 3
problems = ["cheapest-flights-within-k-stops"]
+++

Work in rounds. After the first, you know the cheapest way to each place with one flight, after the
second with two. Each round builds only on the round before.

![The lowest cost to five places with no flight, one and two](visuals/flights-by-round.json)

A round tries each flight once: the cost up to where it starts, from the row **above**, plus its
price. So no way can become more than one flight longer in a round.

## Why not the cheapest route?

![Two ways from a to e: one with fewer flights, one with a lower cost](visuals/five-flights.json)

[Cheapest route](wiki:cheapest-route) keeps one cost for each place and forgets the number of
flights. With a limit, a dearer way with fewer flights can be the one you need.

## Use it when

- There is a limit on the number of steps: "at most `k` stops".
- Costs can be below 0. Nothing here depends on their sign.

Without a limit, and with no cost below 0, [Cheapest route](wiki:cheapest-route) is faster. If only
the number of steps counts, see [Fewest steps](wiki:fewest-steps).

## Template

The animation keeps a cost of ∞ for what can't be reached. Here such a place is not in the
dictionary.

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

At most `k` stops are `k + 1` flights. With n places and no limit, n − 1 rounds are enough, as a
cheapest way never visits a place twice. That is the *Bellman-Ford* algorithm.

If a round after those n − 1 still finds something cheaper, there is a circle whose costs add up to
less than 0.

## Cost

**O(k × E) time** for k rounds over E flights, and O(V) space: only two rows are needed at a time.

## Common mistakes

- Reading from the row that is being filled. In the animation, `d` to `e` would then give 8 in the
  second row, with three flights.
- Mixing up stops and flights. One stop is two flights.
- Beginning a round with an empty row. Places reached earlier would be lost.
- Giving back ∞ when there is no way. Problems usually ask for −1.
