"""The end of a race: from Kofi's phone to his new place."""

from visuals import at, go, scene, step

OLD, WIN = 12_400, 100
NEW = OLD + WIN
assert NEW == 12_500

s = scene(wide=(690, 322), narrow=(340, 440))
s.part("kofi", "phone", at(50, 142, badge=(24, -50)), at(60, 60, badge=(6, -48)), name="Kofi")
s.part("game", "server", at(214, 62, badge=(0, -50)), at(262, 60, badge=(0, -48)), name="Game server")
s.part("board", "server", at(392, 222), at(76, 210), name="Board service")
s.part("db", "database", at(592, 62, value=(0, 72)), at(262, 210, value=(0, 72)), name="Database")
s.part("list", "cache", at(592, 222, value=(0, 72)), at(166, 352, value=(0, 72)), name="Sorted list")
s.wire("play", "kofi", "game", points=[(76, 132), (148, 132), (148, 62), (180, 62)], narrow={"points": [(86, 60), (228, 60)]})
s.wire("result", "game", "board", points=[(248, 62), (392, 62), (392, 182)], narrow={"points": [(262, 120), (262, 142), (90, 142), (90, 170)]})
s.wire("look", "kofi", "board", points=[(50, 200), (50, 230), (358, 230)], narrow={"points": [(60, 120), (60, 170)]})
s.wire("save", "board", "db", points=[(426, 212), (482, 212), (482, 62), (558, 62)], narrow={"points": [(110, 210), (228, 210)]})
s.wire("put", "board", "list", points=[(426, 232), (554, 232)], narrow={"points": [(76, 270), (76, 352), (128, 352)]})

old, new = f"{OLD:,}", f"{NEW:,}"
step(
    "Kofi's phone sends **what he does**. It never sends points.",
    s.draw(now="play", filled={"list": 3}, values={"db": old, "list": old}, moves=[go("play", tag="turn left")]),
)
step(
    "The game server runs the race, so it knows who won. It sends **the result**.",
    s.draw(now="result", filled={"list": 3}, values={"db": old, "list": old}, badges={"game": ("Kofi wins", "done")}, moves=[go("result", tag="race 812, +100", ms=1600)]),
)
step(
    "The result and the new total are stored **in one transaction**.",
    s.draw(now="save", filled={"list": 3}, values={"db": (new, "now"), "list": old}, moves=[go("save", tag="+100", ms=1400)]),
)
step(
    "Then the sorted list gets **the total**. Sent twice, it changes nothing.",
    s.draw(now="put", filled={"list": 3}, values={"db": new, "list": (new, "now")}, moves=[go("put", tag=new)]),
)
step(
    "Kofi's app asks for his place. **The list answers, not the database.**",
    s.draw(
        now=["look", "put"], filled={"list": 3}, values={"db": new, "list": new}, badges={"kofi": ("3,600,000th", "done")},
        moves=[go("look", "put", tag="my place?", round=True, ms=2600)],
    ),
)
