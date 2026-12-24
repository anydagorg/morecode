"""Two matchers want Sana at the same moment. A hold with an end lets only one of them have her."""

from visuals import at, go, scene, step

s = scene(wide=(680, 266), narrow=(340, 310))
s.part("a", "server", at(100, 56, badge=(96, -18)), at(76, 64, badge=(0, -50)), name="Clara's matcher")
s.part("b", "server", at(100, 188, badge=(118, 36)), at(264, 64, badge=(0, -50)), name="Jonas's matcher")
s.part("title", "none", (540, 14), (170, 294), name="Holds")
s.part("sana", "block", at(540, 78, size=(170, 72)), at(84, 236, size=(148, 72)), name="Sana")
s.part("bruno", "block", at(540, 188, size=(170, 72)), at(256, 236, size=(148, 72)), name="Bruno")
s.wire("a_sana", "a", "sana", points=[(134, 56), (447, 56)], narrow={"points": [(56, 124), (56, 192)]})
s.wire("b_sana", "b", "sana", points=[(134, 178), (330, 178), (330, 98), (447, 98)], narrow={"points": [(244, 124), (244, 158), (112, 158), (112, 192)]})
s.wire("b_bruno", "b", "bruno", points=[(134, 198), (447, 198)], narrow={"points": [(284, 124), (284, 192)]})

holds = {}


def hold(driver, rider):
    """What `SET driver rider NX` does: it writes only where there is nothing yet."""
    return holds.setdefault(driver, rider) == rider


step(
    "Clara and Jonas ask at the same moment. For both, **Sana is the closest**.",
    s.draw(hidden=["b_bruno"], open=["a_sana", "b_sana"], values={"sana": "free", "bruno": "free"}),
)
assert hold("sana", "Clara")
step(
    "Clara's matcher says: **hold Sana for 10 s, if nobody has her**. It works.",
    s.draw(now="a_sana", hidden=["b_bruno", "b_sana"], filled={"sana": 1}, values={"sana": "Clara, 10 s", "bruno": "free"}, badges={"a": ("got her", "done")}, moves=[go("a_sana", tag="hold", round=True, ms=1800)]),
)
assert not hold("sana", "Jonas")
step(
    "Jonas's matcher sends the same command a moment later, and is **refused**.",
    s.draw(bad="b_sana", hidden="b_bruno", filled={"sana": 1}, values={"sana": "Clara, 9 s", "bruno": "free"}, badges={"a": ("got her", "done"), "b": ("taken", "bad")}, moves=[go("b_sana", tag="hold", round=True, ms=2000)]),
)
assert hold("bruno", "Jonas")
step(
    "It doesn't wait. It goes on to **Bruno**, the next on Jonas's list.",
    s.draw(now="b_bruno", hidden="b_sana", filled={"sana": 1, "bruno": 1}, values={"sana": "Clara, 8 s", "bruno": "Jonas, 10 s"}, badges={"a": ("got her", "done"), "b": ("got him", "done")}, moves=[go("b_bruno", tag="hold", round=True, ms=1800)]),
)
del holds["sana"]
assert hold("sana", "somebody else")
step(
    "Sana says nothing, so her hold **ends by itself**. Nobody has to clean up.",
    s.draw(hidden=["a_sana", "b_sana"], filled={"bruno": 1}, values={"sana": "free", "bruno": "Jonas, 1 s"}, badges={"b": ("got him", "done")}),
)
