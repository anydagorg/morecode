"""An assumed month of Quillby's bill, by line: most of it is compute."""

from visuals import bars, column, still

NIGHT = 30 * 10 * 40 / 60 * 0.30  # the nightly run: 10 machines for 40 minutes, €0.30 a machine hour
ANALYSTS = 180 * 10 * 0.30  # the analysts' warehouse, the size of 10 machines, 180 hours
SCREEN = 30 * 14 * 10 * 0.30  # the same size, awake 14 hours a night for a wall screen
STORED = 6 * 20  # 6 TB at €20 a TB a month
MOVED = 1 * 80  # 1 TB sent out of the cloud at €80
assert (round(NIGHT), round(ANALYSTS), round(SCREEN), STORED, MOVED) == (60, 540, 1260, 120, 80)
assert round(NIGHT + ANALYSTS + SCREEN) + STORED + MOVED == 2060

still(
    "An assumed month of Quillby's bill, €2,060: €1,860 is compute, €120 storage and €80 moving data.",
    column(
        bars(
            ("Compute: a warehouse awake for a wall screen", SCREEN, "€1,260", "browser", "now"),
            ("Compute: the analysts' queries", ANALYSTS, "€540", "person"),
            ("Storage: 6 TB", STORED, "€120", "database"),
            ("Moving data: 1 TB sent out", MOVED, "€80", "cdn"),
            ("Compute: the nightly runs", NIGHT, "€60", "clock"),
        ),
    ),
)
