"""The 150 viewers of a small video, on any server or all on one."""

from visuals import at, column, scene, still

SERVERS, VIEWERS = 100, 150
follow = SERVERS * (1 - (1 - 1 / SERVERS) ** VIEWERS)  # servers that get one viewer or more, by chance
assert round(follow) == 78


def way(title, note, held, badge):
    s = scene(wide=(310, 280))
    s.part("rye", "queue", at(56, 134, badge=(0, -44)), name="Channel rye")
    for i, words in enumerate(held):
        s.part(f"s{i}", "server", at(190, 42 + i * 92, 0.85, beside=True), name=f"Server {i + 1}", note=words)
    got = [i for i, words in enumerate(held) if words != "none"]
    for i in got:
        y = 42 + i * 92
        s.wire(f"w{i}", "rye", f"s{i}", points=[(100, 122 + i * 12), (128, 122 + i * 12), (128, y), (160, y)] if i != 1 else [(100, y), (160, y)])
    return column(s.draw(now=[f"w{i}" for i in got], badges={"rye": badge}), title=title, note=note)


still(
    "The 150 viewers of Rye at six, on 100 live servers.",
    way("Any server", "By chance they land on 78 of the 100 servers, and each comment goes to all 78.", ["2 viewers", "1 viewer", "3 viewers"], ("78 trips", "bad")),
    way("Grouped by video", "All 150 are on one server, so each comment is sent there once.", ["none", "150 viewers", "none"], ("1 trip", "done")),
)
