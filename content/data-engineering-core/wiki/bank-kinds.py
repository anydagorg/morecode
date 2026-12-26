"""One table for what all accounts share, and one more for each kind with columns of its own."""

from visuals import at, column, scene, still

ROWS = {"current": 500_000, "savings": 240_000, "loans": 60_000}
OWN = {"current": ["overdraft limit", "card payments", "days below zero"], "savings": ["rate", "interest so far", "notice days"], "loans": ["borrowed", "rate", "next payment", "days late"]}
columns = sum(len(names) for names in OWN.values())
filled = sum(ROWS[kind] * len(names) for kind, names in OWN.items())
cells = sum(ROWS.values()) * columns
assert (columns, sum(ROWS.values())) == (10, 800_000)
assert round(100 * filled / cells) == 31

s = scene(wide=(680, 250), narrow=(340, 420))
s.part("all", "block", at(340, 46, size=(280, 68)), at(170, 46, size=(240, 66)), name="daily_balances")
SAYS = {"current": ("current_days", "limit, card use"), "savings": ("savings_days", "rate, interest"), "loans": ("loan_days", "owed, days late")}
for i, (kind, (name, _)) in enumerate(SAYS.items()):
    s.part(kind, "block", at(116 + i * 224, 180, size=(200, 68), badge=(0, 48)), at(206, 158 + i * 96, size=(180, 62), badge=(-130, 0)), name=name)
    x = 116 + i * 224
    top = 340 + (i - 1) * 80
    s.wire(f"w{i}", "all", kind, points=[(top, 81), (top, 112), (x, 112), (x, 144)] if i != 1 else [(340, 81), (340, 144)], narrow={"points": [(292, 60 - i * 14), (308 + i * 10, 60 - i * 14), (308 + i * 10, 158 + i * 96), (298, 158 + i * 96)]})
still(
    "The kinds have 10 columns of their own. In one wide table, 69 of 100 of those cells would be empty.",
    column(s.draw(filled={"all": 1}, values={"all": "800,000 a day"} | {k: says for k, (_, says) in SAYS.items()}, badges={k: f"{n:,}" for k, n in ROWS.items()})),
)
