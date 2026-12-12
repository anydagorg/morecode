"""The tree of choices: every order of three items, each place filled with an unused one."""

from itertools import permutations

from visuals import Drawing, play, show

items = "abc"
places = {"": (2.5, 0)}
for i, order in enumerate(permutations(items)):
    places["".join(order)] = (i, 3)
    places["".join(order[:2])] = (i, 2)
    places[order[0]] = (2 * (i // 2) + 0.5, 1)


def name(chosen):
    return f"n{chosen}"


tree = Drawing(
    [{"id": name(p), "text": p or "–", "x": x, "y": y} for p, (x, y) in places.items()],
    [(name(p[:-1]), name(p)) for p in places if p],
    directed=False,
)
finished = []


def orders(items):
    found, chosen = [], []
    used = set()
    show(
        "Nothing is chosen yet. The first place can have any of the three letters.",
        draw(chosen),
        at="found, chosen",
        **facts(items, chosen, used, found),
    )

    def explore():
        if len(chosen) == len(items):
            found.append("".join(chosen))
            finished.append("".join(chosen))  # hide
            show(
                full(chosen),
                draw(chosen),
                at=["if len(chosen)", "found.append"],
                **facts(items, chosen, used, found),
            )
            return
        for x in items:
            if x in used:
                continue
            chosen.append(x)
            used.add(x)
            if len(chosen) == 1 or chosen[0] == items[0] and len(chosen) == 2:  # hide
                show(
                    puts(x, chosen, items, used),
                    draw(chosen),
                    at=["chosen.append", "used.add"],
                    **facts(items, chosen, used, found),
                )
            explore()
            chosen.pop()
            used.remove(x)
            if chosen == [items[0]] and x == items[1]:  # hide
                show(
                    f"Take `{items[2]}` and `{x}` back, the last one first. Both are free again, and the "
                    f"second place can have the other one.",
                    draw(chosen),
                    at=["chosen.pop()", "used.remove"],
                    **facts(items, chosen, used, found),
                )

    explore()
    return found


def puts(x, chosen, items, used):
    left = " and ".join(f"`{y}`" for y in items if y not in used)
    if len(chosen) == 2:
        return f"Put `{x}` in the second place. Only {left} is left."
    if x == items[0]:
        return f"Put `{x}` in the first place. It is used now, so {left} are left."
    return f"Every order that begins with `{items[items.index(x) - 1]}` is found. Take it back and begin with `{x}`."


def full(chosen):
    """The first two answers come one letter at a time, the others at once."""
    order = "".join(chosen)
    if chosen[0] == "a":
        return f"`{order[-1]}` is the last one. All places are full, so `{order}` is an answer, in green."
    return f"Put `{order[1]}` second, and then only `{order[2]}` is left: `{order}`."


def draw(chosen):
    """The path to the node at work, and the orders that are found."""
    steps = [name("".join(chosen[:n])) for n in range(len(chosen) + 1)]
    return tree.draw(
        open=[*steps, *zip(steps, steps[1:])],
        now=steps[-1],
        done=[name(order) for order in finished],
    )


def facts(items, chosen, used, found):
    return {
        "chosen": " ".join(chosen) or "nothing",
        "unused": " ".join(x for x in items if x not in used) or "none",
        "found": len(found),
    }


found = play(orders, items)
assert found == ["".join(order) for order in permutations(items)]
show(
    "Three letters for the first place, two for the second and one for the last: 3 × 2 × 1 = 6 orders. "
    "One more letter would make 24.",
    tree.draw(done=[name(order) for order in found]),
    found=len(found),
)
