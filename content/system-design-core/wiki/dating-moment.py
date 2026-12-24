"""Two yeses in the same second: with a look before the save, and with one row for both."""

from visuals import at, go, scene, step

s = scene(wide=(680, 266), narrow=(340, 360))
s.part("maya", "phone", at(56, 116, badge=(0, -48)), at(56, 70, badge=(0, -48)), name="Maya")
s.part("jonas", "phone", at(624, 116, badge=(0, -48)), at(284, 70, badge=(0, -48)), name="Jonas")
s.part("m", "block", at(264, 116, size=(140, 64)), at(88, 260, size=(140, 64)), name="Maya says")
s.part("j", "block", at(416, 116, size=(140, 64)), at(252, 260, size=(140, 64)), name="Jonas says")
s.part("how", "none", at(340, 222, value=(0, 28)), at(170, 316, value=(0, 28)), name="Stored in")
s.wire("save_m", "maya", "m", points=[(81, 116), (186, 116)], narrow={"points": [(56, 130), (56, 220)]})
s.wire("save_j", "jonas", "j", points=[(599, 116), (494, 116)], narrow={"points": [(284, 130), (284, 220)]})
s.wire("look_m", "maya", "j", points=[(81, 100), (132, 100), (132, 44), (416, 44), (416, 76)], narrow={"points": [(56, 130), (56, 158), (232, 158), (232, 220)]})
s.wire("look_j", "jonas", "m", points=[(599, 132), (548, 132), (548, 188), (264, 188), (264, 156)], narrow={"points": [(284, 130), (284, 188), (108, 188), (108, 220)]})

looks, saves = ["look_m", "look_j"], ["save_m", "save_j"]
answers = {"m": "–", "j": "–"}


def match():
    return answers["m"] == answers["j"] == "yes"


step(
    "This time both swipe yes at 20:14, **in the same second**.",
    s.draw(hidden=looks + saves, values=answers | {"how": "two rows"}),
)
found = [answers["j"], answers["m"]]
assert found == ["–", "–"]
step(
    "Look first, save later: both look for the other's answer and **find nothing**.",
    s.draw(
        now=looks, hidden=saves, values=answers | {"how": "two rows"},
        moves=[go("look_m", tag="yes?", round=True, ms=2200), go("look_j", tag="yes?", round=True, ms=2200)],
    ),
)
answers |= {"m": "yes", "j": "yes"}
assert match()
step(
    "Then both save a yes, and nobody looks again. **The match is missed.**",
    s.draw(
        bad=saves, hidden=looks, values=answers | {"how": "two rows"}, badges={"maya": ("not told", "bad"), "jonas": ("not told", "bad")},
        moves=[go("save_m", tag="yes"), go("save_j", tag="yes")],
    ),
)
answers |= {"m": "yes", "j": "–"}
assert not match()
step(
    "Now keep both answers in **one row**. Maya's yes is first, so Jonas's waits.",
    s.draw(
        now="save_m", open="save_j", hidden=looks, filled={"m": 1}, values=answers | {"how": ("one row", "now")}, badges={"jonas": "waits"},
    ),
)
answers["j"] = "yes"
assert match()
step(
    "His yes goes in next, and the row gives back **both answers**.",
    s.draw(
        now="save_j", hidden=[*looks, "save_m"], filled={"m": 1, "j": 1}, values=answers | {"how": ("one row", "now")}, badges={"jonas": ("match", "done")},
        moves=[go("save_j", tag="yes", round=True, ms=2000)],
    ),
)
step(
    "**The second yes always sees the first**, so one match is found, once.",
    s.draw(
        now="save_m", back="save_m", hidden=[*looks, "save_j"], filled={"m": 1, "j": 1}, values=answers | {"how": "one row"},
        badges={"maya": ("match", "done"), "jonas": ("match", "done")}, moves=[go("-save_m", tag="match")],
    ),
)
