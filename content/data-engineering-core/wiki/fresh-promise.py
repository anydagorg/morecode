"""What was measured on 100 mornings, the team's own target, and the promise behind it."""

from visuals import at, column, scene, still

BY_SEVEN, BY_EIGHT, LATER = 97, 2, 1  # mornings: ready by 07:00, from then to 08:00, after 08:00
MORNINGS = BY_SEVEN + BY_EIGHT + LATER
assert MORNINGS == 100
MEASURED = BY_SEVEN, BY_SEVEN + BY_EIGHT
TARGET, PROMISE = 95, 90
assert PROMISE <= TARGET  # tighter in time and in share, so the target is always missed first
assert MEASURED == (97, 99) and MEASURED[0] >= TARGET and MEASURED[1] >= PROMISE

s = scene(wide=(680, 252), narrow=(340, 330))
s.part("h1", "none", at(330, 12), at(86, 12), name="Ready by 07:00")
s.part("h2", "none", at(560, 12), at(254, 12), name="Ready by 08:00")
ROWS = [
    ("sli", "SLI", "what we measure", f"{MEASURED[0]} of {MORNINGS}", f"{MEASURED[1]} of {MORNINGS}"),
    ("slo", "SLO", "the team's own target", f"{TARGET} of {MORNINGS}", "none"),
    ("sla", "SLA", "the promise to readers", "none", f"{PROMISE} of {MORNINGS}"),
]
for i, (id, name, note, seven, eight) in enumerate(ROWS):
    y, slim = 66 + i * 74, 46 + i * 100
    s.part(id, "none", at(100, y - 9), at(170, slim), name=name, note=note)
    s.part(f"{id}7", "block", at(330, y, size=(200, 54), badge=(0, 13)), at(86, slim + 52, size=(156, 50), badge=(0, 12)), name=seven)
    s.part(f"{id}8", "block", at(560, y, size=(200, 54), badge=(0, 13)), at(254, slim + 52, size=(156, 50), badge=(0, 12)), name=eight)

still(
    "The last 100 mornings, assumed: how often the report was ready, how often it should be, and what was promised.",
    column(s.draw(values={"sli7": "measured", "sli8": "measured", "slo8": "no target here", "sla7": "no promise here"}, filled={"slo7": 1, "sla8": 1}, badges={"slo7": ("met", "done"), "sla8": ("met", "done")})),
)
