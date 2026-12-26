"""Who works on a Spark job, and how its work is cut up: driver, executors, stages and tasks."""

from visuals import at, column, scene, still

BYTES, PARTITION, CORES, MACHINES = 1.6e12, 2**27, 16, 10  # 128 MB, Spark's default for reading files
assert round(BYTES / PARTITION, -3) == 12_000 and CORES * MACHINES == 160
SHUFFLE = 200  # the default of spark.sql.shuffle.partitions; adaptive execution may merge some of them

a = scene(wide=(320, 262))
a.part("driver", "server", at(160, 42, beside=True), name="Driver", note="plans, hands out")
for i, (name, holds) in enumerate((("executor 1", "16 tasks"), ("executor 2", "16 tasks"), ("8 more", "8 × 16 tasks"))):
    x = 54 + i * 106
    a.part(f"e{i}", "block", at(x, 220, size=(102, 60)), name=name)
    a.wire(f"w{i}", "driver", f"e{i}", points=[(160, 88), (160, 184)] if i == 1 else [(150 + i * 10, 88), (150 + i * 10, 136), (x, 136), (x, 184)])
who = a.draw(values={"e0": "16 tasks", "e1": "16 tasks", "e2": "8 × 16 tasks"}, filled={"e0": 1, "e1": 1, "e2": 1})

b = scene(wide=(320, 262))
b.part("job", "block", at(160, 36, size=(220, 60)), name="job")
b.part("s1", "block", at(160, 130, size=(220, 60)), name="stage 1: read, count")
b.part("s2", "block", at(160, 226, size=(220, 60)), name="stage 2: add up")
b.wire("cut", "job", "s1", points=[(160, 70), (160, 96)])
b.wire("shuffle", "s1", "s2", label="shuffle", points=[(160, 164), (160, 192)], label_at=(174, 182))
what = b.draw(values={"job": "one action", "s1": "12,000 tasks", "s2": "200 tasks"}, now="shuffle")

still(
    "Spark counts a year of clicks for each product. A task is one core's work on one part of the data.",
    column(who, title="Who works", note="One executor on each machine, with 16 cores: 160 tasks run at the same time."),
    column(what, title="What they work on", note="About 12,000 parts to read. A new stage begins where rows have to change machines."),
)
