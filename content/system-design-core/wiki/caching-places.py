"""The four caches a request can stop at on its way to the database."""

from visuals import at, go, scene, step

over = {"badge": (0, -46)}
s = scene(wide=(680, 262), narrow=(340, 340))
s.part("client", "browser", at(58, 126, **over), at(46, 66, **over), name="Client", note="no trip", caches=True)
s.part("cdn", "cdn", at(206, 126, **over), at(168, 66, **over), name="CDN", note="20–40 ms", caches=True)
s.part("app", "server", at(364, 126, **over), at(290, 66, **over), name="In-process", note="ns", caches=True)
s.part("cache", "cache", at(590, 58, **over), at(78, 246, badge=(62, -30)), name="External", note="1 ms")
s.part("db", "database", (590, 190), (262, 246), name="Database", note="50 ms")
s.wire("a", "client", "cdn")
s.wire("b", "cdn", "app")
s.wire("c", "app", "cache", shift=-10, bend=480, narrow={"shift": -10, "bend": 164})
s.wire("d", "app", "db", shift=10, bend=480, narrow={"shift": 8, "bend": 184})


def stop(say, part, *way):
    badges = {} if part == "db" else {part: ("answers", "done")}
    step(
        say,
        s.draw(
            now=[part, *way],
            filled={"cache": 2},
            badges=badges,
            moves=[go(*way[-2:])] if way else [],
        ),
    )


stop("The **client** may already have it: no trip at all.", "client")
stop("A **CDN** answers from near the user: 20 to 40 ms in place of 250 to 300.", "cdn", "a")
stop("The **server's own memory** answers without another network trip.", "app", "a", "b")
stop("An **external cache** is one hop further, and every server shares it.", "cache", "a", "b", "c")
stop("Only what nobody has goes to the **database**.", "db", "a", "b", "d")
