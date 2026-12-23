"""Where the 45 minutes of a system design interview go."""

from visuals import bars, column, still

STEPS = [
    ("Requirements", 5, 5, "table"),
    ("Core entities", 2, 2, "file"),
    ("API contract", 5, 5, "browser"),
    ("Data flow, only for data processing", 5, 5, "queue"),
    ("High-level design", 10, 15, "server"),
    ("Deep dives", 10, 10, "shield"),
]
middle = {name: (low + high) / 2 for name, low, high, _ in STEPS}
assert round(sum(middle.values())) == 40
assert max(middle, key=middle.get) == "High-level design"


def bar(name, low, high, icon):
    minutes = f"{low} min" if low == high else f"{low} to {high} min"
    return (name, middle[name], minutes, icon, *(["now"] if low != high else []))


still(
    "About 40 of the 45 minutes. The rest is for the wrap-up.",
    column(bars(*(bar(*one) for one in STEPS))),
)
