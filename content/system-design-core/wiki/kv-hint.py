"""Machine 12 is down. Its neighbour keeps the write for it and hands it over later."""

from visuals import at, go, scene, step

s = scene(wide=(680, 384), narrow=(340, 480))
s.part("maya", "phone", at(44, 150, badge=(0, -54)), at(56, 66, badge=(0, -48)), name="Maya")
s.part("any", "server", at(214, 150), at(226, 66), name="Any machine")
PLACES = {7: (44, 56), 3: (130, 170), 12: (216, 284), 16: (330, 284)}
for number, (y, x) in PLACES.items():
    s.part(
        f"m{number}", "database",
        at(420, y, 0.8, beside=True, value=(180, -4), badge=(180, 26)),
        at(x, 204 if number != 16 else 402, 0.8, value=(0, 66), badge=(0, 96)),
        name=f"Machine {number}",
    )
s.wire("put", "maya", "any", narrow={})
s.wire("c7", "any", "m7", points=[(248, 138), (320, 138), (320, 44), (388, 44)], narrow={"points": [(212, 124), (212, 144), (56, 144), (56, 171)]})
s.wire("c3", "any", "m3", points=[(248, 150), (336, 150), (336, 130), (388, 130)], narrow={"points": [(222, 124), (222, 156), (170, 156), (170, 171)]})
s.wire("c12", "any", "m12", points=[(248, 162), (336, 162), (336, 216), (388, 216)], narrow={"points": [(240, 124), (240, 144), (284, 144), (284, 171)]})
s.wire("c16", "any", "m16", points=[(248, 174), (320, 174), (320, 330), (388, 330)], narrow={"points": [(231, 124), (231, 402), (254, 402)]})
s.wire("hand", "m16", "m12", points=[(420, 297), (420, 249)], narrow={"points": [(284, 369), (284, 320)]})

SILENT = 10
songs = {"m7": 13, "m3": 13, "m12": 13}
hint = None


def held(**marks):
    values = {id: f"{n} songs" for id, n in songs.items()} | {"m16": "hint for 12" if hint else "no hint"}
    return {id: (text, marks[id]) if id in marks else text for id, text in values.items()}


down = {"m12": ("down", "bad")}
step(
    f"Machine 12 has been silent for {SILENT} seconds. The others count it as **down**.",
    s.draw(bad="m12", hidden=["c16", "hand"], open="c12", values=held(), badges=down),
)
for id in ("m7", "m3"):
    songs[id] += 1
step(
    "Maya adds a song. Machines 7 and 3 save it, and two are enough.",
    s.draw(now=["put", "c7", "c3"], bad=["m12", "c12"], hidden=["c16", "hand"], values=held(m7="now", m3="now"), badges=down | {"maya": ("saved", "done")}, moves=[go("put", "c7", tag="+1 song"), go("put", "c3")]),
)
hint = songs["m7"]
step(
    "Machine 16 is next on the ring. It keeps a **hint**: this one is for 12.",
    s.draw(now="c16", bad=["m12"], open="c12", hidden="hand", values=held(m16="now"), badges=down, moves=[go("c16", tag="14 songs")]),
)
step(
    "Machine 12 comes back with the old list. Within seconds, 16 hears of it.",
    s.draw(hidden=["c16", "hand"], values=held(m12="bad"), badges={"m12": "back"}),
)
songs["m12"], hint = hint, None
assert set(songs.values()) == {14}
step(
    "Machine 16 hands it over and forgets it. **Nobody had to open the list.**",
    s.draw(now="hand", hidden="c16", values=held(m12="now"), badges={"m12": ("caught up", "done")}, moves=[go("hand", tag="14 songs")]),
)
