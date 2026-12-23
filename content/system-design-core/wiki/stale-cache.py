"""A write that leaves an old copy in the cache, and the delete that fixes it."""

from visuals import at, go, scene, step

s = scene(wide=(680, 250), narrow=(340, 356))
s.part("app", "server", (160, 122), (170, 52), name="Server")
s.part("cache", "cache", at(430, 58, value=(92, 0)), at(76, 232, value=(0, 72)), name="Cache")
s.part("db", "database", at(430, 188, value=(92, 0)), at(264, 232, value=(0, 72)), name="Database")
s.wire("copy", "app", "cache", shift=-10, bend=300, narrow={"shift": -16, "bend": 146})
s.wire("row", "app", "db", shift=10, bend=300, narrow={"shift": 16, "bend": 146})

old, new = "old.jpg", ("new.jpg", "done")
step(
    "A user's profile picture is in the database, with a copy in the cache.",
    s.draw(filled={"cache": 1}, values={"cache": old, "db": old}),
)
step(
    "They change it. The write goes to the **database first**.",
    s.draw(now="row", filled={"cache": 1}, values={"cache": (old, "bad"), "db": new}, moves=[go("row", tag="new.jpg")]),
)
step(
    "For a moment the cache still says `old.jpg`, and that's what others see.",
    s.draw(
        bad="copy", back="copy", filled={"cache": 1}, values={"cache": (old, "bad"), "db": new},
        moves=[go("-copy", tag="old.jpg")],
    ),
)
step(
    "So the app **deletes the copy** right after the write.",
    s.draw(now="copy", values={"cache": "empty", "db": new}, moves=[go("copy", tag="delete")]),
)
step(
    "The next read misses and brings back the new one.",
    s.draw(
        now=["row", "copy"], back="row", filled={"cache": 1}, values={"cache": new, "db": new},
        moves=[go("-row", "copy", tag="new.jpg")],
    ),
)
