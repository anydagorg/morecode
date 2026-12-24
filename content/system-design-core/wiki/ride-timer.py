"""The matcher that made an offer crashes, and a note in a queue lets another one go on."""

from visuals import at, go, scene, step

s = scene(wide=(680, 330), narrow=(340, 410))
s.part("a", "server", at(80, 70, badge=(0, -54)), at(64, 66, badge=(0, -50)), name="Matcher A")
s.part("queue", "queue", at(340, 70, value=(0, 72)), at(170, 176, value=(0, 72)), name="Queue")
s.part("b", "server", at(600, 70, badge=(0, -54)), at(276, 66, badge=(0, -50)), name="Matcher B")
s.part("ride", "database", at(340, 236, value=(0, 72)), at(170, 316, value=(0, 72)), name="Clara's ride")
s.wire("note_a", "a", "queue", narrow={"points": [(76, 126), (76, 176), (126, 176)]})
s.wire("due", "queue", "b", points=[(384, 62), (566, 62)], narrow={"points": [(214, 170), (252, 170), (252, 126)]})
s.wire("note_b", "b", "queue", points=[(566, 80), (384, 80)], narrow={"points": [(274, 126), (274, 184), (214, 184)]})
s.wire("save_a", "a", "ride", points=[(80, 130), (80, 236), (306, 236)], narrow={"points": [(46, 126), (46, 316), (136, 316)]})
s.wire("save_b", "b", "ride", points=[(600, 130), (600, 236), (374, 236)], narrow={"points": [(300, 126), (300, 316), (204, 316)]})

later = ["due", "note_b", "save_b"]
step(
    "Before it asks Sana, matcher A leaves a **note** in the queue, due in 10 s.",
    s.draw(now="note_a", hidden=["save_a", *later], values={"queue": ("due in 10 s", "now"), "ride": "searching"}, moves=[go("note_a", tag="check offer 1")]),
)
step(
    "Then it offers her the ride, and **writes down** that this is offer 1.",
    s.draw(now="save_a", hidden=later, values={"queue": "due in 10 s", "ride": ("offer 1: Sana", "now")}, moves=[go("save_a", tag="offer 1")]),
)
step(
    "Matcher A crashes. A timer in its memory would be lost, but **the note is safe**.",
    s.draw(bad="a", hidden=["note_a", "save_a", *later], values={"queue": "due in 4 s", "ride": "offer 1: Sana"}, badges={"a": ("crashed", "bad")}),
)
step(
    "The 10 seconds are over, so the queue hands the note to **matcher B**.",
    s.draw(now="due", bad="a", hidden=["note_a", "save_a", "note_b", "save_b"], values={"queue": "empty", "ride": "offer 1: Sana"}, badges={"a": ("crashed", "bad"), "b": "check offer 1"}, moves=[go("due", tag="check offer 1")]),
)
step(
    "B sees no answer to offer 1. It leaves a new note and makes **offer 2**, to Viktor.",
    s.draw(now=["save_b", "note_b"], bad="a", hidden=["note_a", "save_a", "due"], values={"queue": "due in 10 s", "ride": ("offer 2: Viktor", "now")}, badges={"a": ("crashed", "bad")}, moves=[go("note_b", tag="check offer 2", ms=1400), go("save_b", tag="offer 2", ms=2200)]),
)
step(
    "Note 2 comes after Viktor's yes. **B looks before it acts**, and does nothing.",
    s.draw(now=["due", "save_b"], back="save_b", bad="a", hidden=["note_a", "save_a", "note_b"], values={"queue": "empty", "ride": "Viktor's"}, badges={"a": ("crashed", "bad"), "b": ("all good", "done")}, moves=[go("due", tag="check offer 2", ms=1600), go("-save_b", tag="Viktor's", ms=1600)]),
)
