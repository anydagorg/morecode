"""The tree of choices: every subset once, though two items are equal."""

from visuals import Drawing, play, show

# What each node has chosen, by index, and its place. The last of each row repeats an answer.
places = {
    (): (2, 0),
    (0,): (1, 1),
    (1,): (3, 1),
    (2,): (4, 1),
    (0, 1): (0.5, 2),
    (0, 2): (1.5, 2),
    (1, 2): (3, 2),
    (0, 1, 2): (0.5, 3),
}
nums = [1, 2, 2]


def name(path):
    return "n" + "".join(map(str, path))


choices = Drawing(
    [
        {"id": name(path), "text": " ".join(str(nums[i]) for i in path) or "–", "x": x, "y": y}
        for path, (x, y) in places.items()
    ],
    [(name(path[:-1]), name(path)) for path in places if path],
    directed=False,
)
finished, skipped = [], []


def subsets(nums):
    nums.sort()  # equal ones side by side
    found, chosen = [], []
    path = []  # hide

    def explore(start):
        found.append(chosen.copy())
        if path:  # hide
            show(
                f"Choose `{nums[path[-1]]}`. {shown(chosen)} is an answer, so keep a copy. "
                f"{after(nums, start)}",
                draw(path),
                at=["chosen.append", "found.append"],
                **facts(chosen, found),
            )
        else:
            show(
                "Begin with nothing chosen. That is the first answer: the empty subset.",
                draw(path),
                at=["def explore", "found.append"],
                **facts(chosen, found),
            )
        for i in range(start, len(nums)):
            if i > start and nums[i] == nums[i - 1]:
                skipped.append((*path, i))  # hide
                show(
                    f"The next choice is the other `{nums[i]}`. It would give {shown([*chosen, nums[i]])} "
                    "again, so skip it, in red. Nothing below it is looked at.",
                    draw(path),
                    at=["if i > start", "continue"],
                    **facts(chosen, found),
                )
                continue
            chosen.append(nums[i])
            path.append(i)  # hide
            explore(i + 1)
            chosen.pop()
            finished.append(tuple(path))  # hide
            path.pop()  # hide
            if (*path, i) in [(0, 1), (0,), (1,)]:  # hide
                show(
                    f"Everything below is done, so take the `{nums[i]}` back. "
                    f"{shown(chosen)} is chosen again.",
                    draw(path),
                    at="chosen.pop()",
                    **facts(chosen, found),
                )

    explore(0)
    return found


def after(nums, start):
    if start == len(nums):
        return "No number comes after it, so this path ends."
    return "Only numbers after it may follow."


def shown(chosen):
    return f"`[{', '.join(map(str, chosen))}]`"


def draw(path):
    """The path to the node at work, the nodes that are finished and the choices that are skipped."""
    steps = [tuple(path[:n]) for n in range(len(path) + 1)]
    return choices.draw(
        open=[*map(name, steps), *map(edge, steps[1:])],
        now=name(path),
        done=[*map(name, finished), *map(edge, finished)],
        bad=[*map(name, skipped), *map(edge, skipped)],
    )


def edge(path):
    return name(path[:-1]), name(path)


def facts(chosen, found):
    return {"chosen": str(chosen), "found": len(found)}


found = play(subsets, nums)
assert found == [[], [1], [1, 2], [1, 2, 2], [2], [2, 2]]
show(
    f"{len(found)} subsets, each found once, in green. Equal numbers may both be taken, as in "
    "`[1, 2, 2]`. What is never done is to make the same choice twice from the same place.",
    choices.draw(
        done=[*map(name, [(), *finished]), *map(edge, finished)],
        bad=[*map(name, skipped), *map(edge, skipped)],
    ),
    found=len(found),
)
