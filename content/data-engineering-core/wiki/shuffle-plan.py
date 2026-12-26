"""What `EXPLAIN` prints for a count by product, line by line. The lines are those of Spark 4.3."""

from visuals import column, records, still

PLAN = [
    ("AdaptiveSparkPlan", "may change it"),
    ("HashAggregate", "adds up"),
    ("Exchange", "the shuffle"),
    ("HashAggregate", "partial counts"),
    ("FileScan json", "reads clicks"),
]
shuffles = [i for i, (line, _) in enumerate(PLAN) if line == "Exchange"]
assert len(shuffles) == 1

still(
    "The plan of a count by product. It starts at the bottom, and its one `Exchange` is the shuffle.",
    column(records(["Line of the plan", "What it does"], [list(line) for line in PLAN], now=shuffles)),
)
