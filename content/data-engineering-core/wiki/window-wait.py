"""How long to wait for late clicks: what is still missing, against how old the number is."""

from visuals import bars, column, still

ALL = 100 * 5 * 60
IN_TIME = [(0, 90), (1, 98), (10, 99.8)]  # minutes waited, and the assumed percentage that is in by then
missing = [round(ALL * (100 - share) / 100) for _, share in IN_TIME]
assert ALL == 30_000 and missing == [3_000, 600, 60]
NAMES = ["Don't wait", "Wait 1 minute", "Wait 10 minutes"]

still(
    "The window 12:00 to 12:05 has 30,000 clicks. How many come in time is assumed here.",
    column(
        bars(*((name, value, f"{value:,}") for name, value in zip(NAMES, missing))),
        title="Clicks still missing", note="Waiting longer finds more of them.",
    ),
    column(
        bars(*((name, wait, f"12:{5 + wait:02}") for name, (wait, _) in zip(NAMES, IN_TIME))),
        title="When you see the result", note="Waiting longer makes it older.",
    ),
)
