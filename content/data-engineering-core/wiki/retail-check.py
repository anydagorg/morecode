"""What four tills say they sold, and what arrived in the warehouse."""

from visuals import column, records, still

SAID = {"Lisbon 1": 1_910, "Lisbon 2": 1_742, "Ghent 1": 1_806, "Ghent 2": None}
LOADED = {"Lisbon 1": 1_910, "Lisbon 2": 1_742, "Ghent 1": 1_791, "Ghent 2": None}
rows = []
for till, said in SAID.items():
    gap = "no file" if said is None else LOADED[till] - said
    rows.append([till, "?" if said is None else f"€{said:,}", "nothing" if said is None else f"€{LOADED[till]:,}", gap if said is None else f"€{gap}" if gap >= 0 else f"−€{-gap}"])
assert [row[-1] for row in rows] == ["€0", "€0", "−€15", "no file"]

still(
    "Each file ends with the total that the till **said** it took. Two tills agree, one lost a line of €15, and one has sent nothing.",
    column(records(["till", "said", "loaded", "gap"], rows, focus="gap", done=[0, 1], now=[2, 3])),
)
