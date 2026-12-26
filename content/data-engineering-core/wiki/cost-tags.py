"""The same month's bill, with a team tag on what can carry one."""

from visuals import bars, column, records, still

LINES = [["wall screen", 1260, "sales"], ["analysts", 540, "analytics"], ["nightly runs", 60, "data"], ["storage", 120, "no tag"], ["data sent out", 80, "no tag"]]
assert sum(euros for _, euros, _ in LINES) == 2060
SHARED = sum(euros for _, euros, tag in LINES if tag == "no tag")
TEAMS = {tag: sum(e for _, e, t in LINES if t == tag) for tag in ["sales", "analytics", "data"]}
assert SHARED == 200 and TEAMS == {"sales": 1260, "analytics": 540, "data": 60}

still(
    "With a team tag on each line, €1,860 of €2,060 has an owner. The other €200 needs a rule.",
    column(
        records(["line", "€", "team"], [[line, f"{euros:,}", tag] for line, euros, tag in LINES], focus="team", bad=[3, 4]),
        title="The month's lines",
        note="Shared, or never tagged.",
    ),
    column(
        bars(
            ("Sales", TEAMS["sales"], "€1,260", "person"),
            ("Analytics", TEAMS["analytics"], "€540", "person"),
            ("Data, with the €200 nobody tagged", TEAMS["data"] + SHARED, "€260", "person", "now"),
        ),
        title="Who pays",
        note="The rule here: data takes the rest.",
    ),
)
