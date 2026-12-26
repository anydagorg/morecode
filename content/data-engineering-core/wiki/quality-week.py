"""Orders on each day of the week, and the times of a morning: the numbers this section goes on using."""

from visuals import column, records, still

USUAL = {"Monday": 40_000, "Tuesday": 44_000, "Wednesday": 44_000, "Thursday": 43_000, "Friday": 41_000, "Saturday": 36_000, "Sunday": 32_000}
assert sum(USUAL.values()) == 7 * 40_000  # Quillby's 40,000 orders a day, on average
assert USUAL["Monday"] * 25 == 1_000_000 and USUAL["Sunday"] * 25 == 800_000  # as on 2 and 1 November
assert USUAL["Saturday"] * 25 == 900_000  # as on 31 October

still(
    "What a normal week and a normal morning look like at Quillby. Both are assumptions.",
    column(
        records(["day", "orders"], [[day, f"{count:,}"] for day, count in USUAL.items()]),
        title="Orders placed", note="40,000 a day on average.",
    ),
    column(
        records(
            ["time", "what"],
            [["02:00", "the run starts"], ["02:40", "usually ready"], ["07:00", "the team's target"], ["08:00", "promised to readers"]],
        ),
        title="A morning", note="The report shows yesterday.",
    ),
)
