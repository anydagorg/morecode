"""A still drawing: the lowest cost that waits is final, as any other way starts from a higher one."""

from visuals import column, graph, still

places = {"a": (0, 1), "b": (1, 0), "c": (1, 2), "d": (2, 1), "e": (3, 2)}
costs = {
    ("a", "b"): 2,
    ("a", "c"): 3,
    ("b", "c"): 2,
    ("b", "d"): 7,
    ("c", "d"): 4,
    ("c", "e"): 6,
    ("d", "e"): 1,
}
g = graph(places, list(costs))

waits = {b: cost for (a, b), cost in costs.items() if a == "a"}
low, high = sorted(waits, key=waits.get)
assert (low, high) == ("b", "c") and min(costs.values()) >= 0
step = costs[low, high]
round_by = waits[high] + step
assert waits[low] < waits[high] <= round_by


still(
    f"`a` is finished, `{low}` and `{high}` wait. Any other way to `{low}` has to pass `{high}` first.",
    column(
        g.draw(done=["a", low, ("a", low)], open=high, labels={"a": 0} | waits),
        title=f"Straight to {low}",
        note=f"`{low}` has the lowest cost that waits: {waits[low]}.",
    ),
    column(
        g.draw(
            done="a",
            open=high,
            bad=[low, ("a", high), (low, high)],
            labels={"a": 0, high: waits[high], low: round_by, (low, high): f"+{step}"},
        ),
        title=f"Round by {high}",
        note=f"Already {waits[high]} at `{high}`, then {step} more.",
    ),
)
