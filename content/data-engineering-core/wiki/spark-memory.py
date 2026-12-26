"""A question with two shuffles: two MapReduce jobs with files between them, or one Spark job."""

from visuals import at, go, scene, step

CLICKS, PAIR, COPIES = 3.2e9, 16, 3  # a pair of product numbers is 16 bytes, assumed; HDFS keeps 3 copies by default
pairs = CLICKS * PAIR
assert round(pairs / 1e9) == 51 and round(pairs * COPIES / 1e9) == 154

s = scene(wide=(680, 296), narrow=(340, 474))
s.part("mr", "none", (90, 14), (90, 14), name="MapReduce: two jobs")
s.part("sp", "none", (66, 166), (66, 256), name="Spark: one job")
s.part("c1", "file", at(56, 74, 0.8), at(44, 76, 0.8), name="Clicks")
s.part("j1", "block", at(236, 74, size=(160, 60), badge=(0, 46)), at(230, 70, size=(180, 58), badge=(0, 44)), name="job 1")
s.part("hdfs", "database", at(418, 74, 0.9, badge=(0, -45)), at(84, 160, 0.9, badge=(10, 62)), name="HDFS")
s.part("j2", "block", at(594, 74, size=(160, 60), badge=(0, 46)), at(230, 160, size=(180, 58), badge=(0, 44)), name="job 2")
s.part("c2", "file", at(56, 226, 0.8), at(44, 308, 0.8), name="Clicks")
s.part("s1", "block", at(236, 226, size=(160, 60), badge=(0, 46)), at(230, 302, size=(180, 58), badge=(0, 44)), name="first step")
s.part("s2", "block", at(594, 226, size=(160, 60), badge=(0, 46)), at(230, 410, size=(180, 58), badge=(0, 44)), name="second step")
s.wire("in1", "c1", "j1", points=[(90, 74), (150, 74)], narrow={"points": [(74, 70), (134, 70)]})
s.wire("out1", "j1", "hdfs", points=[(322, 74), (380, 74)], narrow={"points": [(134, 88), (112, 88), (112, 108), (84, 108), (84, 122)]})
s.wire("back1", "hdfs", "j2", points=[(456, 74), (508, 74)], narrow={"points": [(118, 160), (134, 160)]})
s.wire("in2", "c2", "s1", points=[(90, 226), (150, 226)], narrow={"points": [(74, 302), (134, 302)]})
s.wire("mem", "s1", "s2", label="in memory", points=[(322, 226), (508, 226)], label_at=(378, 214), narrow={"points": [(312, 337), (312, 375)], "label_at": (232, 374)})
WIRES = {"in1", "out1", "back1", "in2", "mem"}


def show(say, j1, j2, s1, s2, on=(), stay=(), badges={"hdfs": "no pairs"}, **drawn):
    values = {"j1": j1, "j2": j2, "s1": s1, "s2": s2}
    full = {id: 1 for id, text in values.items() if text in ("makes pairs", "counts pairs")}
    step(say, s.draw(values=values, filled=full, now=list(on), badges=badges, hidden=sorted(WIRES - set(on) - set(stay)), **drawn))


DISK = "shuffle on disk"
WAIT = "not started"
show("What do people open right after the pen? One shuffle finds **pairs** of clicks, another counts them.", WAIT, WAIT, WAIT, WAIT)
show(
    "**MapReduce** needs two jobs. Job 1 puts each customer's clicks in order, and makes pairs.",
    "makes pairs", WAIT, WAIT, WAIT, ["in1"], moves=[go("in1", ms=1200)],
)
show(
    "It ends by writing the pairs to **HDFS**, in three copies: 154 GB. Then the job is over.",
    "done", WAIT, WAIT, WAIT, ["out1"], badges={"hdfs": ("154 GB", "bad")}, moves=[go("out1", tag="pen → ink", ms=1600)],
)
show(
    "Job 2 starts from zero. It **reads the pairs back** from disk, and counts them.",
    "done", "counts pairs", WAIT, WAIT, ["back1"], badges={"hdfs": ("154 GB", "bad")}, moves=[go("back1", ms=1600)],
)
show(
    "**Spark** does both in one job. A pair goes on to the count **in memory**, with no file between.",
    "done", "done", "makes pairs", "counts pairs", ["in2", "mem"], badges={"hdfs": ("154 GB", "bad")}, moves=[go("in2", "mem", ms=2200)],
)
show(
    "Not all is memory: each shuffle writes files to **local disks**, in Spark as in MapReduce.",
    "done", "done", "done", "done", (), ["mem"], badges={"j1": DISK, "j2": DISK, "s1": DISK, "s2": DISK, "hdfs": ("154 GB", "bad")},
)
