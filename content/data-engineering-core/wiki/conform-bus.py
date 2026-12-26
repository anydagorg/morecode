"""A bus matrix: Quillby's processes down, its shared dimensions across."""

from visuals import column, records, still

DIMENSIONS = ["date", "product", "customer"]
USES = {"sales": {"date", "product", "customer"}, "stock": {"date", "product"}, "purchases": {"date", "product"}, "tickets": {"date", "customer"}}
rows = [[process, *("✓" if name in used else "–" for name in DIMENSIONS)] for process, used in USES.items()]
counts = {name: sum(name in used for used in USES.values()) for name in DIMENSIONS}
assert counts == {"date": 4, "product": 3, "customer": 2}

still(
    "A bus matrix: processes down, dimensions across. A column with two ticks or more must be shared.",
    column(records(["process", *DIMENSIONS], rows, now=0), title="Processes and dimensions", note="Quillby begins with sales, which needs all three."),
    column(
        records(["dimension", "used by"], [[name, f"{n} of {len(USES)}"] for name, n in counts.items()], focus="used by"),
        title="Where to take care", note="The more processes use it, the more reports depend on it.",
    ),
)
