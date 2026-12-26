"""Paula's three nights in an attic single: Friday goes to somebody else, and Thursday is given back."""

from visuals import at, go, scene, step

NIGHTS = ["Thu 4", "Fri 5", "Sat 6"]
left = [2, 1, 1]

s = scene(wide=(680, 268), narrow=(340, 370))
s.part("paula", "phone", at(74, 134, badge=(0, -52)), at(74, 66, badge=(0, -50)), name="Paula")
s.part("api", "server", at(212, 134, badge=(0, -54)), at(170, 66, badge=(92, 0)), name="Server")
for i, night in enumerate(NIGHTS):
    s.part(f"n{i}", "block", at(448, 42 + i * 92, size=(140, 60)), at(57 + i * 113, 220, size=(105, 60)), name=night)
s.part("desk", "person", (636, 134), (170, 312), name="Front desk")
s.wire("ask", "paula", "api", narrow={})
for i in range(3):
    y, x, start = 42 + i * 92, 57 + i * 113, 158 + i * 12
    points = [(246, 134), (370, 134)] if i == 1 else [(246, 122 + i * 12), (300, 122 + i * 12), (300, y), (370, y)]
    s.wire(f"w{i}", "api", f"n{i}", points=points, narrow={"points": [(170, 126), (170, 182)] if i == 1 else [(start, 126), (start, 152), (x, 152), (x, 182)]})
s.wire("sell", "desk", "n1", narrow={})


def counts(**marks):
    found = {f"n{i}": f"{n} left" if n else "full" for i, n in enumerate(left)}
    return found | marks


wires = ["w0", "w1", "w2"]
assert all(left)
step(
    "Paula books an attic single. The server reads three nights, all with room.",
    s.draw(now=wires, back=wires, values=counts(), moves=[go("ask", "w1", tag="3 nights?", ms=2000)]),
)
left[1] -= 1
assert left[1] == 0
step(
    "A moment later the front desk sells Friday's last one to a caller.",
    s.draw(now="sell", values=counts(n1=("full", "now")), moves=[go("sell", tag="1 night")]),
)
before = left[0]
left[0] -= 1
step(
    f"The server opens a transaction and takes Thursday: {before} becomes {left[0]}.",
    s.draw(now="w0", values=counts(n0=(f"{before} → {left[0]}", "now")), badges={"api": "begin"}, moves=[go("w0", tag="take 1")]),
)
step(
    "Friday has nothing left to take. **The stay can't be complete.**",
    s.draw(bad=["w1", "n1"], values=counts(n0=f"{before} → {left[0]}", n1=("full", "bad")), badges={"api": "begin"}, moves=[go("w1", tag="take 1")]),
)
left[0] += 1
assert left == [2, 0, 1]
step(
    "So the database gives Thursday back too. **All the nights, or none.**",
    s.draw(
        now="w0", back="w0", values=counts(n0=("2 left", "now")), badges={"api": "rolled back", "paula": ("Friday is full", "bad")},
        moves=[go("-w0", tag="undo")],
    ),
)
