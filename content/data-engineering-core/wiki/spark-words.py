"""Counting the words of customers' reviews on three machines: map, shuffle, reduce."""

from collections import Counter

from visuals import at, go, scene, step

REVIEWS = ["good pen", "ink leaks", "good ink"]


def machine(word):
    """Where a word is counted: Hadoop's own HashPartitioner on a Text, for three reducers."""
    code = 1
    for byte in word.encode():
        code = (31 * code + byte) & 0xFFFFFFFF
    return (code & 0x7FFFFFFF) % 3


words = [review.split() for review in REVIEWS]
pairs = [(i, machine(word), word) for i, line in enumerate(words) for word in line]
counts = Counter(word for _, _, word in pairs)
inbox = [Counter(word for _, to, word in pairs if to == i) for i in range(3)]
assert counts == {"good": 2, "pen": 1, "ink": 2, "leaks": 1} and [set(box) for box in inbox] == [{"good", "pen"}, {"leaks"}, {"ink"}]
assert sum(at_ != to for at_, to, _ in pairs) == 2  # the pairs that leave their machine

s = scene(wide=(680, 240), narrow=(340, 248))
s.part("map", "none", (120, 14), (70, 14), name="Map")
s.part("reduce", "none", (560, 14), (270, 14), name="Reduce")
Y, SLIM = [62, 134, 206], [66, 140, 214]
for i in range(3):
    s.part(f"m{i}", "block", at(120, Y[i], size=(210, 58)), at(70, SLIM[i], size=(134, 58)), name=f"machine {i + 1}")
    s.part(f"r{i}", "block", at(560, Y[i], size=(210, 58)), at(270, SLIM[i], size=(134, 58)), name=f"machine {i + 1}")
WIRES = sorted({(a, b) for a, b, _ in pairs})
for a, b in WIRES:
    s.wire(f"w{a}{b}", f"m{a}", f"r{b}", points=[(232, Y[a]), (448, Y[b])], narrow={"points": [(143, SLIM[a]), (197, SLIM[b])]})
wires = [f"w{a}{b}" for a, b in WIRES]


def show(say, left, right, on=False, **drawn):
    values = {f"m{i}": text for i, text in enumerate(left)} | {f"r{i}": text for i, text in enumerate(right)}
    step(say, s.draw(values=values, hidden=[] if on else wires, now=wires if on else [], **drawn))


def line(found, each):
    return " · ".join(each(word, n) for word, n in found.items())


mapped = [" · ".join(f"{word} 1" for word in review) for review in words]
grouped = [line(box, lambda word, n: word + " 1" * n) for box in inbox]
summed = [line(box, lambda word, n: f"{word} {n}") for box in inbox]
LEFT, RIGHT = {f"m{i}": 1 for i in range(3)}, {f"r{i}": 1 for i in range(3)}
show("Which words do Quillby's customers use most? Three machines have a **review** each.", REVIEWS, ["empty"] * 3)
show("**Map**: each machine cuts up its own review, and notes a 1 for every word.", mapped, ["empty"] * 3, filled=LEFT)
show(
    "**Shuffle**: every word has its machine. Both `good` meet on machine 1.",
    ["sent"] * 3, grouped, True, filled=RIGHT, moves=[go(wire, ms=1600) for wire in wires],
)
show("**Reduce**: each machine adds up its own words. `good` and `ink` lead, with 2 each.", ["done"] * 3, summed, filled=RIGHT)
