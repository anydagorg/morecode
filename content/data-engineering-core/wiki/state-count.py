"""A counter keeps one number for each customer it has seen: the state grows with the customers."""

from visuals import at, go, scene, step

CUSTOMERS = ["Ben", "Mia", "Cleo", "Dan"]
VIEWS = ["Ben", "Mia", "Ben", "Cleo"]
ALL, EACH = 2_000_000, 100  # customers, and an assumed number of bytes for each one's entry
assert ALL * EACH == 200_000_000

s = scene(wide=(680, 270), narrow=(340, 380))
s.part("app", "phone", at(90, 56, 0.9, beside=True), at(60, 44, 0.9, beside=True), name="Quillby app")
s.part("job", "server", at(340, 56, 0.9, beside=True, badge=(156, 0)), at(170, 128, 0.9, beside=True, badge=(-82, 0)), name="Counter")
s.part("state", "none", at(340, 136, badge=(160, 0)), at(90, 182, badge=(190, 0)), name="state: views today")
for i, name in enumerate(CUSTOMERS):
    s.part(f"k{i}", "block", at(100 + i * 160, 208, size=(140, 60)), at(90 + i % 2 * 160, 256 + i // 2 * 72, size=(140, 56)), name=name)
s.wire("view", "app", "job", points=[(220, 56), (306, 56)], narrow={"points": [(60, 80), (60, 128), (136, 128)]})
s.wire("write", "job", "state", points=[(340, 90), (340, 118)], narrow={"points": [(170, 162), (170, 178)]})


def show(say, held, on=(), now=(), **drawn):
    seen = VIEWS[:held]
    values = {f"k{i}": str(seen.count(n)) if n in seen else "no entry" for i, n in enumerate(CUSTOMERS)}
    filled = {f"k{i}": 1 for i, n in enumerate(CUSTOMERS) if n in seen}
    marked = [f"k{CUSTOMERS.index(n)}" for n in now]
    step(say, s.draw(values=values, filled=filled, now=list(on) + marked, hidden=sorted({"view", "write"} - set(on)), **drawn))


def views(say, held):
    who = VIEWS[held - 1]
    show(say, held, ["view", "write"], [who], moves=[go("view", tag=who, ms=1100), go("write", tag="+1", ms=1500)])


show("How often has each customer viewed a product today? The counter starts with **nothing**.", 0)
views("Ben views a page. The counter makes an **entry** for Ben, with 1.", 1)
views("Mia views one too, and gets a new entry.", 2)
views("Ben views another. Ben's entry goes to **2**, and no entry is added.", 3)
views("Cleo views one. The state grows with each **new customer**, not with each view.", 4)
assert len(set(VIEWS)) == 3
show("With 2 million customers at an assumed 100 bytes each, this state could reach **200 MB**.", 4, badges={"state": "up to 200 MB"})
