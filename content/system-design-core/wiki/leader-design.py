"""The whole leaderboard, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 330), narrow=(340, 476))
s.part("app", "phone", (50, 76), (76, 40), name="App", note="sends moves")
s.part("game", "server", (210, 76), (262, 40), name="Game servers", note="know who won")
s.part("board", "server", (390, 76), (76, 186), name="Board service")
s.part("db", "database", (610, 76), (262, 186), name="Database", note="results, totals")
s.part("list", "cache", (390, 236), (76, 320), name="Sorted list")
s.part("again", "clock", (610, 236), (262, 320), name="Repair job", note="every minute")
s.part("copy", "cache", (210, 236), at(76, 440, beside=True), name="Copy", note="takes over")
s.wire("play", "app", "game", narrow={})
s.wire("result", "game", "board", narrow={"points": [(262, 117), (262, 130), (96, 130), (96, 146)]})
s.wire("look", "app", "board", points=[(50, 37), (50, 16), (390, 16), (390, 36)], narrow={"points": [(56, 117), (56, 146)]})
s.wire("save", "board", "db", narrow={})
s.wire("put", "board", "list", points=[(390, 136), (390, 198)], narrow={})
s.wire("read", "db", "again", points=[(610, 153), (610, 201)], narrow={})
s.wire("resend", "again", "list", narrow={})
s.wire("follow", "list", "copy", narrow={})
still(
    "A result goes to the database, then to the list. A look goes to the list alone.",
    column(s.draw(now=["look", "put"], filled={"list": 3, "copy": 3})),
)
