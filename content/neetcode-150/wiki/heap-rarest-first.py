"""A still drawing: the slots a schedule takes when the rarest task goes first, or the commonest."""

from collections import Counter

from visuals import array, column, still

tasks, rest = "AAABBC", 2


def schedule(rank):
    """The slots, each given to the ready task with the lowest `rank` of how many are left."""
    left, free, slots = Counter(tasks), {}, []
    while left:
        ready = [t for t in left if free.get(t, 0) <= len(slots)]
        if not ready:
            slots.append("–")
            continue
        task = min(ready, key=lambda t: (rank(left[t]), t))
        free[task] = len(slots) + rest + 1
        slots.append(task)
        left[task] -= 1
        if not left[task]:
            del left[task]
    return slots


def empty(slots):
    return [i for i, task in enumerate(slots) if task == "–"]


rare, common = schedule(lambda n: n), schedule(lambda n: -n)
assert "".join(common) == "ABCAB–A" and len(empty(common)) == 1
assert len(rare) == 9 and len(empty(rare)) == 3

still(
    f"`{tasks}`, with {rest} slots between two of the same. An empty slot is red.",
    column(
        array(rare, bad=empty(rare)),
        title="The rarest first",
        note=f"{len(rare)} slots. `A` waits for itself.",
    ),
    column(
        array(common, bad=empty(common), done=[i for i, t in enumerate(common) if t != "–"]),
        title="The most remaining first",
        note=f"{len(common)} slots. `B` and `C` fill the rests of `A`.",
    ),
)
