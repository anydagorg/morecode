"""The list a player reads: one with the sizes, and for each size one with its segments."""

from visuals import column, records, still

SECONDS, LONG = 6, 600
count = LONG // SECONDS
assert count == 100


def clock(second):
    return f"{second // 60}:{second % 60:02}"


rows = [(clock(i * SECONDS), f"1080p/{i + 1:03}") for i in (0, 1, 2, 3, count - 1)]
assert rows[-1] == ("9:54", "1080p/100")
rows.insert(4, ("…", "…"))
still(
    "Two small text files are enough to play the film in one size.",
    column(
        records(["size", "speed", "its list"], [("360p", "0.5 Mb/s", "360p.m3u8"), ("720p", "2.5 Mb/s", "720p.m3u8"), ("1080p", "5 Mb/s", "1080p.m3u8")], focus="speed", now=2),
        title="First: which sizes are there?", note="What the line has to give, in megabits (Mb) a second.",
    ),
    column(
        records(["starts at", "segment"], rows, focus="segment"),
        title="Then: the segments of 1080p", note="100 rows. A jump to 0:18 starts with segment 004.",
    ),
)
