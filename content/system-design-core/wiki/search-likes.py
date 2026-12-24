"""A thousand likes, and three changes of the index."""

from visuals import at, go, scene, step

WORDS, FIRST = 4, 8
s = scene(wide=(680, 176), narrow=(340, 330))
s.part("people", "person", at(44, 66), at(44, 58), name="Likes")
s.part("log", "queue", at(196, 66), at(166, 58), name="Log")
s.part("counter", "server", at(380, 66, value=(0, 74), badge=(0, -48)), at(284, 58, value=(0, 74), badge=(-60, -44)), name="Like counter")
s.part("lists", "block", at(594, 66, size=(150, 64), badge=(0, 56)), at(100, 270, size=(150, 64), badge=(0, 48)), name="Lists of 4 words")
s.wire("like", "people", "log")
s.wire("read", "log", "counter")
s.wire("write", "counter", "lists", narrow={"points": [(284, 150), (284, 270), (183, 270)]})

real = listed = writes = 0


def after(likes):
    """Ten seconds of likes: the count goes up, and the lists hear of it when it has doubled."""
    global real, listed, writes
    real += likes
    told = real >= FIRST and real >= 2 * listed
    if told:
        listed = real
        writes += WORDS
    assert real < max(FIRST, 2 * listed)
    return told


def values(mark=None):
    return {"counter": f"{real:,} likes", "lists": (f"at {listed:,}", mark) if mark else f"at {listed:,}"}


assert after(8)
step(
    "Elin's post gets its 8th like and **joins the most liked list** of its 4 words.",
    s.draw(now=["like", "read", "write"], values=values("now"), badges={"lists": "4 changes"}, moves=[go("like", "read", "write", tag="8 likes", ms=2600)]),
)
assert not after(6)
step(
    "Ten seconds later: 14 likes. That is **not double**, so the lists stay at 8.",
    s.draw(now=["like", "read"], values=values(), badges={"counter": ("wait", "open"), "lists": "4 changes"}, moves=[go("like", "read", tag="6 likes", ms=2000)]),
)
assert after(5) and real == 19
step(
    "19 likes. That is **more than double**, so the post moves up in all 4 lists.",
    s.draw(now=["read", "write"], values=values("now"), badges={"lists": "8 changes"}, moves=[go("like", "read", "write", tag="5 likes", ms=2600)]),
)
assert after(981) and real == 1_000
step(
    "Now everybody sees it: 981 likes in ten seconds. They are **added up first**.",
    s.draw(now=["read", "write"], values=values("now"), badges={"lists": "12 changes"}, moves=[go("like", "read", tag="981 likes", ms=2000), go("write", tag="1,000", ms=2000)]),
)
assert (writes, real * WORDS) == (12, 4_000)
step(
    "1,000 likes cost **12 changes**. One change for each like and word: 4,000.",
    s.draw(filled={"lists": 1}, values=values(), badges={"lists": ("12, not 4,000", "done")}),
)
