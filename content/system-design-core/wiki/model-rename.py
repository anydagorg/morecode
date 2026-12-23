"""One user changes their name: one row to write when it is stored once, every post when it is copied."""

from visuals import at, go, scene, step

OLD, NEW = "ana", "ana_m"
POSTS = [901, 902, 903]
posts = [f"p{post}" for post in POSTS]

s = scene(wide=(680, 300), narrow=(340, 330))
s.part("app", "server", (60, 150), (52, 52), name="Server")
s.part(
    "user", "block",
    at(320, 62, size=(150, 56), badge=(0, -44)), at(230, 60, size=(150, 56), badge=(0, -42)), name="user 42",
)
for i, part in enumerate(posts):
    s.part(
        part, "block",
        at(590, 50 + i * 94, size=(150, 56), badge=(0, 48)), at(58 + i * 112, 250, size=(102, 56), badge=(0, 48)),
        name=f"post {POSTS[i]}",
    )
s.wire("write", "app", "user", points=[(60, 110), (60, 62), (237, 62)], narrow={"points": [(86, 60), (147, 60)]})
for i, part in enumerate(posts):
    lane, y, x = (i - 1) * 9, 50 + i * 94, 58 + i * 112
    s.wire(
        f"join{i}", part, "user",
        points=[(507, y), (470, y), (425, 62 + lane), (403, 62 + lane)],
        narrow={"points": [(x, 214), (x, 184), (230 + lane, 130), (230 + lane, 96)]},
    )
    s.wire(
        f"copy{i}", "app", part,
        points=[(94, 150 + lane), (420, 150 + lane), (470, y), (507, y)],
        narrow={"points": [(52 + lane, 112), (52 + lane, 150), (x, 192), (x, 214)]},
    )
joins = [f"join{i}" for i in range(len(posts))]
copies = [f"copy{i}" for i in range(len(posts))]


def names(user, *written):
    """What the user's row and each post hold."""
    return {"user": user} | dict(zip(posts, written, strict=True))


once = ["user_id 42"] * len(posts)
writes = 1 + len(posts)
assert writes == 4
step(
    "Stored once: the name `ana` is in one row, and posts hold only `user_id`.",
    s.draw(filled={"user": 1}, values=names(OLD, *once), hidden=[*joins, *copies]),
)
step(
    "User 42 becomes `ana_m`. That is **one write**.",
    s.draw(
        now="write", filled={"user": 1}, values=names(NEW, *once), badges={"user": ("1 write", "done")},
        hidden=[*joins, *copies], moves=[go("write", tag=NEW)],
    ),
)
step(
    "The price: a feed has to **join** each post to its user to show the name.",
    s.draw(
        now=joins, filled={"user": 1}, values=names(NEW, *once), hidden=copies,
        moves=[go(wire, round=True, ms=1800) for wire in joins],
    ),
)
step(
    "The other way: each post keeps a **copy** of `ana`. A feed needs no join.",
    s.draw(filled={"user": 1}, values=names(OLD, *[OLD] * len(posts)), hidden=[*joins, *copies]),
)
step(
    f"The same rename now takes **{writes} writes**: the user and every post.",
    s.draw(
        now=["write", *copies], filled={"user": 1}, values=names(NEW, *[NEW] * len(posts)),
        badges={"user": (f"{writes} writes", "bad")}, hidden=joins, moves=[go(wire) for wire in ["write", *copies]],
    ),
)
step(
    "Miss one and it still says `ana`. **Copy only when reads need it.**",
    s.draw(
        bad=["copy2", "p903"], filled={"user": 1}, values=names(NEW, NEW, NEW, OLD),
        badges={"p903": ("old name", "bad")}, hidden=joins,
    ),
)
