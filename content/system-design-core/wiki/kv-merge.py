"""Two changes made at the same time, and three ways to end up with one list."""

from visuals import at, column, scene, still

BEFORE = 14
maya, jonas = BEFORE + 1, BEFORE + 1
joined = BEFORE + 2
assert (maya, joined) == (15, 16)


def way(title, note, result, badge, bad=None):
    s = scene(wide=(220, 226))
    size = (102, 56)
    s.part("maya", "block", at(55, 32, size=size), name="Maya")
    s.part("jonas", "block", at(165, 32, size=size), name="Jonas")
    s.part("list", "block", at(110, 146, size=(120, 56), badge=(0, 52)), name="The list")
    s.wire("a", "maya", "list", points=[(55, 68), (55, 90), (90, 90), (90, 110)])
    s.wire("b", "jonas", "list", points=[(165, 68), (165, 90), (130, 90), (130, 110)])
    values = {"maya": f"{maya} songs", "jonas": f"{jonas} songs", "list": f"{result} songs"}
    return column(
        s.draw(now=[w for w in ("a", "b") if w != bad], bad=bad, filled=None if bad else {"list": 1}, values=values, badges={"list": badge}),
        title=title, note=note,
    )


still(
    "The list had 14 songs, and each of them added one at the same time.",
    way("The last one wins", "The later clock time stays. Simple, but Maya's song is gone and nobody hears of it.", jonas, ("1 song lost", "bad"), bad="a"),
    way("The app joins them", "The store hands over both versions. The app needs code to join them.", joined, ("both there", "done")),
    way("The store joins them", "It knows the value is a set, so it adds up the changes. Only for a few types.", joined, ("both there", "done")),
)
