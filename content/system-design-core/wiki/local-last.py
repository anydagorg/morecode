"""Two buyers and one pack of candles: with a check and then a write, and with both in one step."""

from visuals import at, go, scene, step

s = scene(wide=(680, 280), narrow=(340, 390))
s.part("lea", "server", at(110, 60, badge=(120, -18)), at(76, 70, badge=(0, -52)), name="Lea's order")
s.part("tom", "server", at(110, 200, badge=(120, 18)), at(264, 70, badge=(0, -52)), name="Tom's order")
s.part("row", "database", at(540, 124, value=(0, 72), badge=(0, -52)), at(170, 280, value=(0, 72), badge=(94, 0)), name="Candles")
s.wire("a", "lea", "row", points=[(144, 60), (360, 60), (360, 112), (506, 112)], narrow={"points": [(76, 130), (76, 190), (156, 190), (156, 241)]})
s.wire("b", "tom", "row", points=[(144, 200), (360, 200), (360, 136), (506, 136)], narrow={"points": [(264, 130), (264, 190), (184, 190), (184, 241)]})

count = 1
step("Mill Lane has **one pack left**. Lea and Tom order it at the same moment.", s.draw(values={"row": f"{count} left"}))
seen = [count, count]
step(
    "Check first, write later: both orders read the count, and **both see 1**.",
    s.draw(
        now=["a", "b"], back=["a", "b"], values={"row": f"{count} left"}, badges={"lea": f"sees {seen[0]}", "tom": f"sees {seen[1]}"},
        moves=[go("-a", tag="1", ms=1600), go("-b", tag="1", ms=1600)],
    ),
)
assert all(one >= 1 for one in seen)
count = seen[1] - 1
step(
    "Both write 0 and both say yes. **One pack is sold twice.**",
    s.draw(
        bad=["a", "b"], values={"row": (f"{count} left", "bad")}, badges={"lea": ("sold", "bad"), "tom": ("sold", "bad")},
        moves=[go("a", tag="0", ms=1600), go("b", tag="0", ms=1600)],
    ),
)
count = 1
step(
    "Now **check and write in one step**. Lea's locks the row, so Tom's waits.",
    s.draw(
        now="a", open="b", values={"row": (f"{count} left", "now")}, badges={"row": "locked", "tom": "waits"},
        moves=[go("a", tag="take 1 if ≥ 1", ms=1600)],
    ),
)
count -= 1
step(
    "Lea's order commits. The count is 0 and the row is free again.",
    s.draw(now="a", open="b", values={"row": f"{count} left"}, badges={"lea": ("sold", "done"), "tom": "waits"}, moves=[go("a", tag="commit")]),
)
assert count < 1
step(
    "Tom's check runs on the **new count** and fails. **One pack, one buyer.**",
    s.draw(
        now="b", values={"row": f"{count} left"}, badges={"lea": ("sold", "done"), "tom": ("none left", "bad")},
        moves=[go("b", tag="take 1 if ≥ 1", ms=1600)],
    ),
)
