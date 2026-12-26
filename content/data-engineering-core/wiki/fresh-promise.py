"""What was measured on 100 mornings, the team's own target, and the promise behind it."""

from visuals import at, column, scene, still

BY_SEVEN, BY_EIGHT, LATER = 97, 2, 1  # mornings: ready by 07:00, from then to 08:00, after 08:00
MORNINGS = BY_SEVEN + BY_EIGHT + LATER
assert MORNINGS == 100
MEASURED = BY_SEVEN, BY_SEVEN + BY_EIGHT
TARGET, PROMISE = 95, 98
assert MEASURED == (97, 99) and MEASURED[0] >= TARGET and MEASURED[1] >= PROMISE

s = scene(wide=(680, 252), narrow=(340, 330))
s.part("h1", "none", at(330, 12), at(86, 12), name="Ready by 07:00")
s.part("h2", "none", at(560, 12), at(254, 12), name="Ready by 08:00")
ROWS = [
    ("sli", "SLI", "what we measure", f"{MEASURED[0]} of {MORNINGS}", f"{MEASURED[1]} of {MORNINGS}"),
    ("slo", "SLO", "the team's own target", f"{TARGET} of {MORNINGS}", "not a target"),
    ("sla", "SLA", "the promise to readers", "not promised", f"{PROMISE} of {MORNINGS}"),
]
for i, (id, name, note, seven, eight) in enumerate(ROWS):
    y, slim = 66 + i * 74, 48 + i * 98
    s.part(id, "none", at(100, y - 9), at(170, slim), name=name, note=note)
    s.part(f"{id}7", "block", at(330, y, size=(200, 54), badge=(76, -27)), at(86, slim + 52, size=(156, 44), badge=(60, -22)), name=seven)
    s.part(f"{id}8", "block", at(560, y, size=(200, 54), badge=(76, -27)), at(254, slim + 52, size=(156, 44), badge=(60, -22)), name=eight)

still(
    "Is yesterday in the report? The last 100 mornings, assumed: what was measured, what the team aims for, and what it has promised.",
    column(s.draw(filled={"slo7": 1, "sla8": 1}, badges={"slo7": ("met", "done"), "sla8": ("met", "done")})),
)
