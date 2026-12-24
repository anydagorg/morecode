"""Mira's program in a sealed box: 40 inputs go in, 40 answers come out, and nothing else does."""

from visuals import at, column, scene, still

CASES = 40


def trips(boxes, limit):
    """How many trips the ferry makes when the boxes go on in order."""
    count, load = 0, limit
    for box in boxes:
        if load + box > limit:
            count, load = count + 1, 0
        load += box
    return count


assert trips([40, 30, 60, 20], 100) == 2

s = scene(wide=(680, 250), narrow=(340, 470))
s.part("cases", "file", at(56, 118), at(110, 38, beside=True), name=f"{CASES} test cases")
s.part("code", "file", at(270, 104), at(110, 200), name="Mira's code", note="nobody has read it")
s.part("clock", "clock", at(420, 104), at(240, 200), name="1 s a case", note="256 MB")
s.part("judge", "shield", at(596, 118, badge=(0, -58)), at(110, 386, badge=(122, 0)), name="Checker", note="compares")
s.wire("wall", "code", "clock", plain=True, width=5, points=[(345, 34), (510, 34), (510, 212), (180, 212), (180, 34), (345, 34)], narrow={"points": [(170, 130), (316, 130), (316, 294), (24, 294), (24, 130), (170, 130)]})
s.wire("in", "cases", "code", points=[(90, 118), (236, 118)], narrow={"points": [(110, 74), (110, 164)]})
s.wire("out", "code", "judge", points=[(514, 118), (564, 118)], narrow={"points": [(110, 298), (110, 347)]})
still(
    "Mira's code runs in a sealed box. Only its answers come out.",
    column(s.draw(now="wall", badges={"judge": ("40 of 40 right", "done")})),
)
