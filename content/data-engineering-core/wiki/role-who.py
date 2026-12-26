"""Four titles around one subject, late parcels, and what each of them hands over."""

from visuals import at, column, scene, still

s = scene(wide=(680, 326), narrow=(340, 442))
ROLES = [
    ("de", "Data engineer", "the deliveries table", "new every night"),
    ("ae", "Analytics engineer", "what late means", "after due day"),
    ("da", "Analyst", "late parcels by city", "Lyon: 8%"),
    ("ds", "Data scientist", "who will be late", "a prediction"),
]
for i, (id, role, made, value) in enumerate(ROLES):
    y, slim = 42 + i * 80, 30 + i * 108
    s.part(id, "person", at(44, y, 0.8, beside=True), at(26, slim, 0.7, beside=True), name=role)
    s.part(f"{id}w", "block", at(486, y, size=(330, 62)), at(188, slim + 52, size=(290, 56)), name=made)
    s.wire(f"w{id}", id, f"{id}w", points=[(240, y), (313, y)], narrow={"points": [(26, slim + 30), (26, slim + 52), (35, slim + 52)]})

still(
    "Who makes what, around late parcels at Quillby. The 8% and the prediction are made-up examples.",
    column(s.draw(now=["wde"], filled={"dew": 1}, values={f"{id}w": value for id, _, _, value in ROLES})),
)
