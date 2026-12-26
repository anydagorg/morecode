"""The Twitter design, wired one endpoint at a time."""

from visuals import at, go, scene, step

s = scene(wide=(680, 270), narrow=(340, 400))
s.part("app", "phone", at(60, 128, badge=(0, -52)), at(170, 60, badge=(74, 0)), name="Client")
s.part("api", "server", at(290, 128, badge=(0, -52)), at(170, 188, badge=(88, 0)), name="Service")
s.part("tweets", "database", at(520, 58, value=(92, 0), badge=(92, -30)), at(76, 312, value=(0, 72)), name="Tweets")
s.part("follows", "database", at(520, 196, value=(92, 0)), at(264, 312, value=(0, 72)), name="Follows")
s.wire("ask", "app", "api")
s.wire("tweet", "api", "tweets", shift=-10, bend=410, narrow={"shift": -14, "bend": 262})
s.wire("follow", "api", "follows", shift=10, bend=410, narrow={"shift": 14, "bend": 262})

tweet, follow = "user_id: 7", "42 follows 7"
step(
    "Start with a service and two stores. No endpoint works yet.",
    s.draw(hidden=["ask", "tweet", "follow"]),
)
step(
    "`POST /v1/tweets`: user 7 posts, and the tweet is **stored**.",
    s.draw(
        now=["ask", "tweet"], hidden="follow", values={"tweets": tweet}, badges={"app": "1 of 3"},
        moves=[go("ask", "tweet", tag="POST /v1/tweets", ms=2600)],
    ),
)
step(
    "`POST /v1/follows`: user 42 follows user 7. A **second store**.",
    s.draw(
        now=["ask", "follow"], values={"tweets": tweet, "follows": follow}, badges={"app": "2 of 3"},
        moves=[go("ask", "follow", tag="POST /v1/follows", ms=2600)],
    ),
)
step(
    "`GET /v1/feed`: the service looks up **who user 42 follows**.",
    s.draw(
        now=["ask", "follow"], values={"tweets": tweet, "follows": (follow, "now")},
        badges={"app": "2 of 3"},
        moves=[go("ask", "follow", tag="GET /v1/feed", ms=2600)],
    ),
)
step(
    "Then it reads **user 7's tweets** and sends them back.",
    s.draw(
        now=["tweet", "ask"], back=["tweet", "ask"],
        values={"tweets": (tweet, "now"), "follows": follow}, badges={"app": ("3 of 3", "done")},
        moves=[go("-tweet", "-ask", tag="tweets of 7", ms=2600)],
    ),
)
step(
    "All three work. The **cache** is only a note, for the deep dives.",
    s.draw(
        values={"tweets": tweet, "follows": follow},
        badges={"app": ("3 of 3", "done"), "api": "cache later?"},
    ),
)
