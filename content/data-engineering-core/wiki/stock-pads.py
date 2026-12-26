"""The pads in four places, on four evenings: where they are, today and on any past day."""

from visuals import column, records, still

EVENINGS = ["Wed", "Thu", "Fri", "Sat"]
LEFT = {"Berlin": [840, 815, 790, 772], "Lyon": [510, 505, 498, 490], "on the road": [60, 60, 60, 0], "Lisbon": [12, 0, 0, 48]}
assert LEFT["Lisbon"][3] == 0 + LEFT["on the road"][2] - 12  # 60 arrive on Saturday, and 12 are sold

still(
    "Pads in four of 403 places, at the end of each day. On Thursday evening Lisbon had none, and 60 were on their way.",
    column(records(["pads in", *EVENINGS], [[place, *left] for place, left in LEFT.items()], focus="Thu", now=3)),
)
