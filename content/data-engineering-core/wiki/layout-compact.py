"""Small files from a load every five minutes, and the compaction that rewrites them."""

from math import ceil

from visuals import at, go, scene, step

DAY = 100 * 86_400 * 500 / 4  # bytes of one day in Parquet: a quarter of the JSON, assumed
A_LOAD, LOADS = 10, 288  # files each load writes, assumed, and loads a day
FILES = A_LOAD * LOADS
size = DAY / FILES
assert FILES == 2_880 and round(size / 1e3) == 375 and FILES // 2 == 1_440
COMPACT = ceil(DAY / 135e6)  # files of about 135 MB
assert COMPACT == 8 and round(DAY / COMPACT / 1e6) == 135
OPEN, CORES, DISKS = 0.01, 160, 10e9  # seconds to open a file, cores, bytes a second for the cluster
opening, reading = FILES * OPEN / CORES, DAY / DISKS
assert round(opening, 2) == 0.18 and round(reading, 2) == 0.11 and opening > reading

s = scene(wide=(680, 190), narrow=(340, 420))
s.part("load", "block", at(98, 92, size=(176, 80)), at(170, 46, size=(260, 66)), name="each load")
s.part("small", "block", at(340, 92, size=(210, 100), badge=(78, -52)), at(170, 196, size=(280, 90), badge=(104, -46)), name="today's folder")
s.part("big", "block", at(582, 92, size=(176, 100)), at(170, 364, size=(280, 90)), name="compacted")
s.wire("add", "load", "small", points=[(189, 92), (232, 92)], narrow={"points": [(170, 80), (170, 148)]})
s.wire("pack", "small", "big", label="compaction", points=[(448, 92), (491, 92)], label_at=(470, 30), narrow={"points": [(170, 244), (170, 316)], "label_at": (232, 286)})


def show(say, small, big, on=(), **drawn):
    values = {"load": "10 × 375 KB", "small": small, "big": big}
    full = {"big": 1 if big != "nothing yet" else 0}
    step(say, s.draw(values=values, filled=full, hidden=sorted({"add", "pack"} - set(on)), now=list(on), **drawn))


show("A load every five minutes writes **10 files of 375 KB** into the folder of the day.", "10 files", "nothing yet", ["add"], moves=[go("add", ms=1400)])
show("By noon the folder holds **1,440 files**, and by midnight 2,880.", "2,880 files", "nothing yet", ["add"], moves=[go("add", ms=1400)])
show("At an assumed 10 ms a file, **opening takes longer than reading** this day.", "2,880 files", "nothing yet", badges={"small": ("slow", "bad")})
show("At night, **compaction** rewrites them as 8 files of 135 MB, with the same rows.", "2,880 files", "8 files", ["pack"], moves=[go("pack", ms=1800)])
show("In a table format the table is now the 8 new files. The old ones are **deleted later**.", "old, not read", "8 files")
