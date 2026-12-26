"""A still drawing: without a copy every answer is the same list, which is empty at the end."""

from visuals import Drawing, column, still

nums = [1, 2]


def subsets(keep):
    found, chosen = [], []

    def explore(start):
        found.append(keep(chosen))
        for i in range(start, len(nums)):
            chosen.append(nums[i])
            explore(i + 1)
            chosen.pop()

    explore(0)
    return found


def drawn(found, mark):
    """The places of `found` above, each with an arrow to the list it holds."""
    last = len(found) - 1
    lists = list({id(one): one for one in found}.values())
    nodes = [{"id": f"at{i}", "text": str(i), "x": i, "y": 0} for i in range(len(found))]
    for i, one in enumerate(lists):
        x = i if len(lists) > 1 else last / 2
        nodes.append({"id": f"list{i}", "text": f"[{','.join(map(str, one))}]" if one else "empty", "x": x, "y": 1})
    edges = [
        (f"at{i}", f"list{[id(other) for other in lists].index(id(one))}")
        for i, one in enumerate(found)
    ]
    return Drawing(nodes, edges, True).draw(**{mark: [f"list{i}" for i in range(len(lists))]})


wrong, good = subsets(lambda chosen: chosen), subsets(lambda chosen: chosen.copy())
assert wrong == [[], [], [], []] and len(set(map(id, wrong))) == 1
assert good == [[], [1], [1, 2], [2]] and len(set(map(id, good))) == 4

still(
    "The subsets of `1` and `2`, once the search is over: the places of `found`, and the list in each.",
    column(drawn(wrong, "bad"), title="found.append(chosen)", note="One list, four times."),
    column(drawn(good, "done"), title="found.append(chosen.copy())", note="Four lists, one for each answer."),
)
