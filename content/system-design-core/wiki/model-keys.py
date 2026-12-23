"""Rows of users and posts, joined by the key they share."""

from visuals import at, column, scene, still

USERS = [(41, "omar"), (42, "ana"), (43, "li")]
POSTS = [(901, 42, "Beach day"), (902, 43, "New bike"), (903, 42, "Pasta recipe")]
ME = 42
mine = [post for post, user, _ in POSTS if user == ME]
assert (ME, "ana") in USERS and len(mine) == 2
assert {user for _, user, _ in POSTS} <= {user for user, _ in USERS}

s = scene(wide=(680, 250), narrow=(340, 470))
s.part("users", "none", (120, 20), (170, 20), name="users.id")
s.part("posts", "none", (530, 20), (170, 238), name="posts.user_id")
for i, (user, name) in enumerate(USERS):
    s.part(
        f"u{user}", "block",
        at(120, 68 + i * 72, size=(180, 56)), at(62 + i * 108, 68, size=(92, 56)),
        name=f"id {user}", note=name,
    )
for i, (post, user, words) in enumerate(POSTS):
    s.part(
        f"p{post}", "block",
        at(530, 68 + i * 72, size=(240, 56)), at(190, 288 + i * 72, size=(236, 56)),
        name=f"id {post} · user_id {user}", note=words,
    )
for i, post in enumerate(mine):
    n = [row[0] for row in POSTS].index(post)
    y, below = 68 + n * 72, 288 + n * 72
    lane, side, turn = (-8, 24, 160) if i == 0 else (8, 42, 174)
    s.wire(
        f"w{post}", f"p{post}", f"u{ME}",
        points=[(402, y), (310 + lane, y), (310 + lane, 140 + lane), (218, 140 + lane)],
        narrow={"points": [(64, below), (side, below), (side, turn), (170 + lane, turn), (170 + lane, 104)]},
    )
wires = [f"w{post}" for post in mine]
still(
    "User 42 wrote posts 901 and 903. Both rows hold the number 42, and that is the whole link.",
    column(
        s.draw(
            now=wires,
            filled={f"u{ME}": 1},
            values={f"u{user}": name for user, name in USERS} | {f"p{post}": words for post, _, words in POSTS},
        )
    ),
)
