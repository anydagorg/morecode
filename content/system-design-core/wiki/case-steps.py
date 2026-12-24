"""The six steps every case study follows, and what each one leaves on the board."""

from visuals import at, column, scene, still

STEPS = [
    ("Features", "what it does", "person"),
    ("Qualities", "how well", "clock"),
    ("Entities", "the nouns", "file"),
    ("API", "the calls", "browser"),
    ("Design", "the boxes", "server"),
    ("Deep dives", "the hard parts", "shield"),
]
s = scene(wide=(690, 126), narrow=(340, 366))
for i, (name, note, icon) in enumerate(STEPS):
    s.part(f"s{i}", icon, at(62 + i * 114, 40, 0.82), at(88 + i % 2 * 164, 40 + i // 2 * 126, 0.82), name=name, note=note, number=i + 1)
for i in range(1, len(STEPS)):
    s.wire(f"w{i}", f"s{i - 1}", f"s{i}", plain=True, narrow=False)
still("The same six steps in every design. The last two take most of the time.", column(s.draw(now=["s4", "s5"])))
