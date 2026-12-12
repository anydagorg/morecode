"""The graph: words one letter apart, visited in the order of their distance."""

from collections import deque
from itertools import combinations

from visuals import graph, play, show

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
g = graph(places, edges)
near = {word: [b if a == word else a for a, b in edges if word in (a, b)] for word in places}
came = {}


def fewest(start, near):
    steps = {start: 0}
    queue = deque([start])
    show(
        "Two words are joined when they differ in one letter. How many changes lead from `cat` to `dog`? "
        "Start at `cat`, with 0.",
        draw(queue, steps),
        at=["steps =", "queue ="],
        **facts(queue),
    )
    while queue:
        word = queue.popleft()
        new = []  # hide
        for other in near[word]:
            if other not in steps:
                steps[other] = steps[word] + 1
                queue.append(other)
                new.append(other)  # hide
                came[other] = word  # hide
        old = [other for other in near[word] if other not in new]  # hide
        show(
            takes(word, new, old, steps),
            draw(queue, steps, word),
            at=["queue.popleft", "if other", *(["steps[other] =", "queue.append"] if new else [])],
            **facts(queue),
        )
    return steps


def takes(word, new, old, steps):
    start = f"Take `{word}` from the front."
    if not new:
        why = "" if came.get("dog") else " What has a number was reached sooner, so no better way comes."
        return f"{start} Nothing beside it is new.{why}"
    joins = "joins" if len(new) == 1 else "join"
    say = f"{start} {some(new)} {joins} the back, one step further: {steps[new[0]]}."
    missed = [other for other in old if steps[other] == steps[word]]
    if missed:
        say += f" {some(missed)} is there already, so leave it."
    return say


def some(words):
    return " and ".join(f"`{word}`" for word in words)


def draw(queue, steps, word=None):
    finished = [w for w in steps if w not in queue and w != word]
    return g.draw(open=list(queue), now=word, done=finished, labels=steps)


def facts(queue):
    return {"queue": " ".join(queue) or "empty"}


steps = play(fewest, "cat", near)
path = ["dog"]
while path[-1] != "cat":
    path.append(came[path[-1]])
path.reverse()
assert len(path) - 1 == steps["dog"] == 3
assert list(steps.values()) == sorted(steps.values())
deep = ["cat", "cut", "cot", "dot", "dog"]
assert all(b in near[a] for a, b in zip(deep, deep[1:]))
show(
    f"`dog` is {steps['dog']} steps away, in green. A walk that follows one path to its end could have "
    "found `cat`, `cut`, `cot`, `dot`, `dog` first, and answered 4.",
    g.draw(done=[*path, *zip(path, path[1:])], labels=steps),
)
