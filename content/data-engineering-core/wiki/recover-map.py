"""Three kinds of trouble, and the way back from each."""

from visuals import at, column, scene, still

CASES = [
    ("pass", "A connection drops", "passes by itself", "Try again", "after a wait"),
    ("stop", "A step fails", "the run stops", "Run from there", "fix cause first"),
    ("wrong", "A bad deploy", "bad rows get in", "Restore, reload", "and check"),
]

s = scene(wide=(680, 272), narrow=(340, 474))
for i, (id, what, effect, back, how) in enumerate(CASES):
    y, slim = 46 + i * 90, 34 + i * 166
    s.part(id, "block", at(170, y, size=(230, 60)), at(170, slim, size=(230, 52)), name=what)
    s.part(f"{id}b", "block", at(510, y, size=(230, 60)), at(170, slim + 76, size=(230, 52)), name=back)
    s.wire(f"w{i}", id, f"{id}b", points=[(289, y), (391, y)], narrow={"points": [(170, slim + 28), (170, slim + 48)]})

still(
    "A fault that passes, a run that stops and wrong data that got in each have their own way back.",
    column(s.draw(values={id: effect for id, _, effect, _, _ in CASES} | {f"{id}b": how for id, *_, how in CASES}, filled={f"{id}b": 1 for id, *_ in CASES})),
)
