"""What keeping the raw data costs, and what renting more machines for the night buys."""

from visuals import at, bars, column, scene, still

GB, PRICE = 16e9 / 2**30, 0.023  # Quillby's raw sales in GiB; $ a GiB a month
WORK = 8  # machine-hours of transforming a night, an assumption
assert round(GB * PRICE, 2) == 0.34 and (WORK / 1, WORK / 8) == (8, 1)
assert (2 + WORK, 2 + WORK // 8) == (10, 3)  # begun at 02:00, ready at

s = scene(wide=(320, 148))
s.part("table", "table", at(48, 56), name="16 GB", note="raw sales")
s.part("price", "none", at(215, 52), name="$0.34", note="a month to keep", big=True)

still(
    "Two costs that fell: keeping the raw data, and having many machines for a short time.",
    column(s.draw(), title="Keeping everything", note="At a list price of $0.023 a GiB a month."),
    column(
        bars(("1 machine", WORK, "ready 10:00", "server", "bad"), ("8 machines", WORK / 8, "ready 03:00", "server", "done")),
        title="Transforming it",
        note="Say the job is 8 machine-hours. Both start at 02:00, and rented by use they cost about the same.",
    ),
)
