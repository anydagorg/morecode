"""The six steps every data case study follows, and the question each one answers."""

from visuals import at, column, scene, still

STEPS = [
    ("Requirements", "who asks what", "person"),
    ("Sources and scale", "what we get", "file"),
    ("Data model", "what a row is", "table"),
    ("Pipeline design", "how it gets there", "server"),
    ("Quality", "how we know", "shield"),
    ("Deep dives", "the hard parts", "clock"),
]
s = scene(wide=(690, 250), narrow=(340, 366))
for i, (name, note, icon) in enumerate(STEPS):
    s.part(f"s{i}", icon, at(118 + i % 3 * 226, 44 + i // 3 * 126, 0.82), at(88 + i % 2 * 164, 40 + i // 2 * 126, 0.82), name=name, note=note, number=i + 1)
for i in (1, 2, 4, 5):
    s.wire(f"w{i}", f"s{i - 1}", f"s{i}", plain=True, narrow=False)
still("The same six steps in every design. The data model decides most of what comes after it.", column(s.draw(now="s2")))
