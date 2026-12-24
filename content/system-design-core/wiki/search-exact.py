"""The rough order of the index, and the right order of the page."""

from visuals import column, records, still

LISTED = {"Priya": 2_100, "Theo": 1_200, "Elin": 1_000}
REAL = {"Priya": 2_300, "Theo": 1_250, "Elin": 1_900}
assert all(LISTED[n] <= REAL[n] < 2 * LISTED[n] for n in LISTED)
rough = sorted(LISTED, key=lambda n: -LISTED[n])
right = sorted(REAL, key=lambda n: -REAL[n])
assert rough == ["Priya", "Theo", "Elin"] and right == ["Priya", "Elin", "Theo"]

still(
    "The list finds the posts. The real counts put them in order.",
    column(
        records(["Post", "Likes"], [[f"{n}'s", f"{LISTED[n]:,}"] for n in rough], bad=2, notes={2: "old count"}),
        title="In the list", note="Take the top 100. Each count is at least half of the real one.",
    ),
    column(
        records(["Post", "Likes"], [[f"{n}'s", f"{REAL[n]:,}"] for n in right], done=1, notes={1: "up one"}),
        title="On the screen", note="Ask for the 100 real counts, sort again, and show the first 20.",
    ),
)
