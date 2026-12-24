"""A search for a phrase: two lists, what is in both, and a look at the text."""

from visuals import at, go, scene, step

TEXTS = {
    310: "Cold shower after the match",
    322: "Missed the meteor, I was in the shower",
    347: "My first meteor through a telescope",
    358: "Meteor shower over the lake tonight",
}


def having(word):
    return [post for post in sorted(TEXTS, reverse=True) if word in TEXTS[post].lower().replace(",", "").split()]


meteor, shower = having("meteor"), having("shower")
both = [post for post in shower if post in meteor]
phrase = [post for post in both if "meteor shower" in TEXTS[post].lower()]
assert (meteor, shower, both, phrase) == ([358, 347, 322], [358, 322, 310], [358, 322], [358])


def said(posts):
    return ", ".join(map(str, posts))


s = scene(wide=(680, 270), narrow=(340, 416))
s.part("maya", "phone", at(44, 130, badge=(0, -50)), at(40, 56, badge=(4, 70)), name="Maya")
s.part("search", "server", at(200, 130, value=(0, 74)), at(170, 56, value=(84, 0)), name="Search server")
s.part("meteor", "block", at(400, 52, size=(150, 60)), at(84, 216, size=(140, 60)), name="meteor")
s.part("shower", "block", at(400, 208, size=(150, 60)), at(256, 216, size=(140, 60)), name="shower")
s.part("texts", "database", at(610, 130, badge=(0, -50)), at(170, 346, badge=(94, 0)), name="Posts", note="their text")
s.wire("ask", "maya", "search")
s.wire("m", "search", "meteor", bend=276, shift=-10, narrow={"points": [(150, 122), (150, 154), (84, 154), (84, 178)]})
s.wire("s", "search", "shower", bend=276, shift=10, narrow={"points": [(190, 122), (190, 154), (256, 154), (256, 178)]})
s.wire("t", "search", "texts", points=[(234, 130), (576, 130)], narrow={"points": [(170, 122), (170, 307)]})

step(
    "Maya wants `\"meteor shower\"`. Each word has its own list, **on its own server**.",
    s.draw(now="ask", hidden="t", values={"meteor": said(meteor), "shower": said(shower)}, moves=[go("ask", tag="2 words")]),
)
step(
    "Both lists come to the search server. That is **80 KB each at most**.",
    s.draw(now=["m", "s"], back=["m", "s"], hidden="t", values={"meteor": said(meteor), "shower": said(shower)}, moves=[go("-m", tag=said(meteor), ms=1800), go("-s", tag=said(shower), ms=1800)]),
)
assert 10_000 * 8 == 80_000
step(
    "Only two posts are **in both lists**: Elin's 358 and Priya's 322.",
    s.draw(hidden="t", values={"meteor": said(meteor), "shower": said(shower), "search": (said(both), "now")}),
)
step(
    "Priya wrote \"Missed the meteor, I was in the shower\". Not side by side: **out**.",
    s.draw(now="t", values={"meteor": said(meteor), "shower": said(shower), "search": said(both)}, badges={"texts": ("322 is out", "bad")}, moves=[go("t", tag="2 texts", round=True, ms=2200)]),
)
step(
    "Elin's post is the answer. **Lists find the words, the text proves the phrase.**",
    s.draw(now="ask", back="ask", values={"meteor": said(meteor), "shower": said(shower), "search": said(phrase)}, badges={"maya": ("1 post", "done")}, moves=[go("-ask", tag="post 358")]),
)
