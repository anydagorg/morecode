"""One playlist on three machines: one of them misses a write, and the next read repairs it."""

from visuals import at, go, scene, step

s = scene(wide=(680, 330), narrow=(340, 430))
s.part("maya", "phone", at(52, 74), at(76, 50), name="Maya")
s.part("jonas", "phone", at(52, 226, badge=(0, 74)), at(264, 50, badge=(-78, 0)), name="Jonas")
s.part("any", "server", at(226, 150), at(170, 176), name="Any machine")
for i, number in enumerate((7, 12, 3)):
    s.part(
        f"m{number}", "database",
        at(486, 50 + i * 100, 0.86, value=(122, -12), badge=(122, 18)),
        at(56 + i * 114, 310, 0.86, value=(0, 68), badge=(0, 98)),
        name=f"Machine {number}",
    )
s.wire("put", "maya", "any", points=[(77, 74), (130, 74), (130, 140), (192, 140)], narrow={"points": [(76, 106), (76, 166), (136, 166)]})
s.wire("get", "jonas", "any", points=[(77, 226), (130, 226), (130, 160), (192, 160)], narrow={"points": [(264, 106), (264, 166), (204, 166)]})
s.wire("c7", "any", "m7", points=[(260, 140), (360, 140), (360, 50), (454, 50)], narrow={"points": [(160, 234), (160, 252), (56, 252), (56, 275)]})
s.wire("c12", "any", "m12", points=[(260, 150), (454, 150)], narrow={"points": [(170, 234), (170, 275)]})
s.wire("c3", "any", "m3", points=[(260, 160), (360, 160), (360, 250), (454, 250)], narrow={"points": [(180, 234), (180, 252), (284, 252), (284, 275)]})

COPIES, WRITE, READ = 3, 2, 2
songs = {"m7": 12, "m12": 12, "m3": 12}
assert len(songs) == COPIES


def held(**marks):
    return {id: (f"{n} songs", marks[id]) if id in marks else f"{n} songs" for id, n in songs.items()}


step(
    "The store has 20 machines. Three of them keep a copy of this playlist.",
    s.draw(values=held()),
)
reached = ["m7", "m3"]
for id in reached:
    songs[id] += 1
assert len(reached) == WRITE and songs == {"m7": 13, "m12": 12, "m3": 13}
down = {"m12": ("restarting", "bad")}
step(
    "Maya adds a song. Machine 12 is restarting and **misses the write**.",
    s.draw(now=["put", "c7", "c3"], bad="c12", values=held(m7="now", m3="now"), badges=down, moves=[go("put", "c7", tag="+1 song"), go("put", "c3")]),
)
step(
    "Two copies out of three are enough, so Maya sees **saved**.",
    s.draw(now="put", back="put", values=held(), badges=down, moves=[go("-put", tag="saved")]),
)
asked = ["m12", "m3"]
answers = [songs[id] for id in asked]
assert len(asked) == READ and sorted(answers) == [12, 13]
step(
    "Machine 12 is back. Jonas opens the list, and **two copies disagree**.",
    s.draw(now=["get", "c12", "c3"], back=["c12", "c3"], values=held(m12="bad"), badges={"m12": ("old", "bad")}, moves=[go("get", "c12", tag="?"), go("get", "c3")]),
)
step(
    f"The newer version wins. Jonas gets **{max(answers)} songs**.",
    s.draw(now="get", back="get", values=held(), badges={"m12": ("old", "bad"), "jonas": ("13 songs", "done")}, moves=[go("-get", tag="13 songs")]),
)
songs["m12"] = max(answers)
assert set(songs.values()) == {13}
step(
    "The old copy gets the newer one too. **The read repaired it.**",
    s.draw(now="c12", values=held(m12="now"), badges={"m12": ("repaired", "done"), "jonas": ("13 songs", "done")}, moves=[go("c12", tag="13 songs")]),
)
