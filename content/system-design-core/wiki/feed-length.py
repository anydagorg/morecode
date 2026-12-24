"""A stored feed keeps 500 numbers. What is older is built when somebody asks for it."""

from visuals import at, column, scene, still

KEEP, PAGE = 500, 20
assert KEEP // PAGE == 25
one = KEEP * 16
assert one == 8_000 and one * 120_000_000 == 960 * 10**9  # about 1 TB for 120M feeds
assert KEEP * 1_000 * 120_000_000 == 60 * 10**12  # with whole posts of 1 KB

s = scene(wide=(680, 250), narrow=(340, 470))
s.part("new", "file", at(44, 60), at(170, 38, beside=True), name="New post")
s.part("first", "block", at(200, 60, size=(140, 68)), at(170, 132, size=(210, 60)), name="1 to 20")
s.part("rest", "block", at(382, 60, size=(200, 68)), at(170, 200, size=(210, 60)), name="21 to 500")
s.part("old", "block", at(596, 60, size=(140, 68)), at(170, 300, size=(210, 60)), name="501 and older")
s.part("posts", "database", (596, 192), (170, 410), name="Posts")

s.wire("in", "new", "first", narrow={})
s.wire("out", "rest", "old", narrow={})
s.wire("build", "posts", "old", leave="top", enter="bottom", narrow={"leave": "top", "enter": "bottom"})
still(
    "Noor's stored feed. A new number pushes the oldest one out.",
    column(
        s.draw(
            now="in", open=["out", "build", "old"], filled={"first": 1, "rest": 1},
            values={"first": "page 1", "rest": "pages 2 to 25", "old": "built if asked"},
        )
    ),
)
