"""A still drawing: the queue is sorted by distance, so a later way to a word is never shorter."""

from collections import deque
from itertools import combinations

from visuals import array, column, graph, still

places = {
    "cat": (0, 1),
    "cut": (1, 0),
    "cot": (1, 2),
    "hut": (2, 0),
    "dot": (2, 1),
    "cog": (2, 3),
    "dog": (3, 2),
}
edges = [
    (a, b)
    for a, b in combinations(places, 2)
    if sum(x != y for x, y in zip(a, b, strict=True)) == 1
]
near = {word: [b if a == word else a for a, b in edges if word in (a, b)] for word in places}

steps, queue, lines = {"cat": 0}, deque(["cat"]), []
while queue:
    word = queue.popleft()
    new = [other for other in near[word] if other not in steps]
    steps |= {other: steps[word] + 1 for other in new}
    queue += new
    assert [steps[w] for w in queue] == sorted(steps[w] for w in queue), "the line is sorted"
    blank = [""] * (3 - len(queue))
    lines.append(
        array([*(steps[w] for w in queue), *blank], now=[list(queue).index(w) for w in new])
    )

known = {word: steps[word] for word in ("cat", "cut", "cot", "hut")}
assert "cot" in near["cut"] and steps["cut"] + 1 == 2 > steps["cot"] == 1

still(
    "The line is sorted by distance. So the first number a word gets is its smallest.",
    column(
        *lines[:3],
        title="Steps in line after cat, cut, cot",
        note="What is new, marked, joins the back.",
    ),
    column(
        graph(places, edges).draw(now=["cut", ("cut", "cot")], done="cot", labels=known),
        title="A later way to cot",
        note="By `cut` it would be 2 steps, not 1.",
    ),
)
