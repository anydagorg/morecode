"""Ten times the players on four nodes, split by points or by player: who has to answer for Kofi's place."""

from visuals import at, column, scene, still

PLAYERS = 300_000_000
RANGES = [("20,000 and up", 12), ("8,000 to 19,999", 48), ("2,000 to 7,999", 90), ("under 2,000", 150)]
assert sum(n for _, n in RANGES) * 1_000_000 == PLAYERS
KOFI = 12_500
in_his = 24
place = RANGES[0][1] + in_his
assert place == 36 and place * 1_000_000 * 100 // PLAYERS == 12
each = place // 4
assert each * 4 == place


def nodes(names, answers, asked, total):
    s = scene(wide=(320, 366))
    values = {}
    for i, name in enumerate(names):
        s.part(f"n{i}", "block", at(160, 36 + i * 72, size=(186, 56), badge=(0, 0)), name=name)
        values[f"n{i}"] = answers[i]
    s.part("sum", "none", at(160, 316, value=(0, 26)), name="Kofi's place")
    return s.draw(filled={f"n{i}": 1 for i in asked}, values=values | {"sum": (total, "done")})


still(
    "300M players on 4 nodes. The full boxes work for Kofi's place.",
    column(
        nodes([name for name, _ in RANGES], [f"{RANGES[0][1]}M, all ahead", f"Kofi, {in_his}M ahead", "not asked", "not asked"], [0, 1], f"12M + 24M = {place}M"),
        title="By points", note="The top 10 are on one node. For a place, ask his node and add how many players are on the nodes above.",
    ),
    column(
        nodes([f"Players, part {i}" for i in range(1, 5)], [f"{each}M ahead"] * 4, range(4), f"4 × {each}M = {place}M"),
        title="By player", note="The top 10 and every place need an answer from all four nodes.",
    ),
)
