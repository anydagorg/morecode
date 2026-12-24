"""Elin's post is cut into words, and its id joins the list of each word."""

from visuals import at, go, scene, step

POST, TEXT = 358, "Meteor shower over the lake tonight"
SKIP = {"over", "the"}
lists = {"meteor": [347, 322], "shower": [322, 310], "lake": [291], "tonight": [357, 356]}
cut = [word for word in TEXT.lower().split() if word not in SKIP]
assert cut == list(lists)

s = scene(wide=(680, 330), narrow=(340, 440))
s.part("elin", "phone", at(44, 60), at(40, 50), name="Elin")
s.part("log", "queue", at(200, 60), at(160, 50), name="Log")
s.part("indexer", "server", at(380, 60, value=(0, 74)), at(290, 50, value=(0, 74)), name="Indexer")
s.part("maya", "phone", at(620, 60, badge=(-76, 0)), at(40, 170, badge=(72, 0)), name="Maya")
for i, word in enumerate(lists):
    s.part(word, "block", at(94 + i * 164, 266, size=(144, 60)), at(96 + i % 2 * 164, 290 + i // 2 * 108, size=(132, 60)), name=word)
s.wire("post", "elin", "log")
s.wire("read", "log", "indexer")
WAYS = [
    ([(356, 152), (356, 178), (94, 178), (94, 228)], [(263, 144), (263, 192), (96, 192), (96, 252)]),
    ([(372, 152), (372, 198), (258, 198), (258, 228)], [(317, 144), (317, 252)]),
    ([(388, 152), (388, 198), (422, 198), (422, 228)], [(281, 144), (281, 206), (171, 206), (171, 340), (96, 340), (96, 360)]),
    ([(404, 152), (404, 178), (586, 178), (586, 228)], [(299, 144), (299, 220), (185, 220), (185, 340), (260, 340), (260, 360)]),
]
for i, (word, (wide, narrow)) in enumerate(zip(lists, WAYS, strict=True)):
    s.wire(f"to{i}", "indexer", word, points=wide, narrow={"points": narrow})
s.wire("ask", "maya", "lake", points=[(620, 120), (620, 200), (422, 200), (422, 228)], narrow={"points": [(40, 230), (40, 242), (12, 242), (12, 398), (22, 398)]})
TO = [f"to{i}" for i in range(4)]


def held():
    return {word: ", ".join(map(str, posts)) for word, posts in lists.items()}


step(
    "Elin writes \"Meteor shower over the lake tonight\". It goes into a **log**.",
    s.draw(now="post", hidden=["ask", *TO], values=held(), moves=[go("post", tag="post 358")]),
)
step(
    "The indexer **cuts the text into words**, in small letters: six of them.",
    s.draw(now="read", hidden=["ask", *TO], values=held() | {"indexer": "6 words"}, moves=[go("read", tag="post 358")]),
)
step(
    "`over` and `the` are in very many posts, so they are left out. **Four stay.**",
    s.draw(hidden=["ask", *TO], values=held() | {"indexer": ("4 words", "now")}),
)
for word in cut:
    lists[word].insert(0, POST)
assert all(posts == sorted(posts, reverse=True) for posts in lists.values())
step(
    "The post's number, 358, goes to the front of the list of **each word**.",
    s.draw(now=TO, hidden="ask", values=held() | {"indexer": "4 words"}, moves=[go(wire, tag="358" if i == 0 else None, ms=1800) for i, wire in enumerate(TO)]),
)
step(
    "Maya searches for `lake`. **One list has the answer**, and no text was read.",
    s.draw(now="ask", hidden=TO, filled={"lake": 1}, values=held(), badges={"maya": ("2 posts", "done")}, moves=[go("ask", tag="lake")]),
)
