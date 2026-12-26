"""Nine clicks on three machines: a filter works where they are, and a group-by has to move them."""

from collections import Counter

from visuals import at, go, scene, step

CLICKS = [["pen", "pen", "ink"], ["pen", "ink", "pad"], ["pen", "ink", "pen"]]
HOME = {"pen": 0, "ink": 1, "pad": 2}
kept = [[click for click in here if click == "pen"] for here in CLICKS]
counts = Counter(click for here in CLICKS for click in here)
sent = sum(HOME[click] != i for i, here in enumerate(CLICKS) for click in here)
assert counts == {"pen": 5, "ink": 3, "pad": 1} and sent == 6

s = scene(wide=(680, 268), narrow=(340, 276))
s.part("before", "none", (120, 14), (70, 14), name="Clicks")
s.part("after", "none", (560, 14), (270, 14), name="After")
Y, SLIM = [62, 134, 206], [66, 140, 214]
for i in range(3):
    s.part(f"a{i}", "block", at(120, Y[i], size=(210, 58), badge=(220, 46) if i == 2 else None), at(70, SLIM[i], size=(134, 58), badge=(100, 46) if i == 2 else None), name=f"machine {i + 1}")
    s.part(f"b{i}", "block", at(560, Y[i], size=(210, 58)), at(270, SLIM[i], size=(134, 58)), name=f"machine {i + 1}")
for i in range(3):
    for j in range(3):
        s.wire(f"w{i}{j}", f"a{i}", f"b{j}", points=[(232, Y[i]), (448, Y[j])], narrow={"points": [(143, SLIM[i]), (197, SLIM[j])]})
ALL = {f"w{i}{j}" for i in range(3) for j in range(3)}
STAY = [f"w{i}{i}" for i in range(3)]
GROUP = sorted({f"w{i}{HOME[click]}" for i, here in enumerate(CLICKS) for click in here})


def show(say, after, on=(), **drawn):
    values = {f"a{i}": " ".join(here) for i, here in enumerate(CLICKS)} | {f"b{i}": text for i, text in enumerate(after)}
    step(say, s.draw(values=values, now=list(on), hidden=sorted(ALL - set(on)), **drawn))


RIGHT = {f"b{i}": 1 for i in range(3)}
show("Nine clicks on Quillby's products lie on three machines.", ["empty"] * 3)
show(
    "**Keep the pens**: each machine looks at its own clicks. Nothing crosses the network.",
    [" ".join(here) for here in kept], STAY, filled=RIGHT, badges={"a2": ("0 rows sent", "done")}, moves=[go(w) for w in STAY],
)
show("**Count each product**: now there are pens on all three machines, and none has the total.", ["empty"] * 3, open=["a0", "a1", "a2"])
show(
    "So each product gets one machine, and every click goes there: a **shuffle**.",
    [f"{counts[product]} × {product}" for product in HOME], GROUP,
    filled=RIGHT, badges={"a2": (f"{sent} of 9 sent", "bad")}, moves=[go(w, ms=1600) for w in GROUP],
)
show("Each machine counts what it has, and that is the **whole** count of its products.", [f"{product} {counts[product]}" for product in HOME], done=["b0", "b1", "b2"], filled=RIGHT)
