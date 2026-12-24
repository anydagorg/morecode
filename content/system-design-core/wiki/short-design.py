"""The whole URL shortener, with the parts the deep dives added."""

from visuals import at, column, scene, still

s = scene(wide=(690, 316), narrow=(340, 466))
s.part("clicks", "phone", (44, 82), (76, 40), name="Clicks")
s.part("makers", "browser", (44, 234), (264, 40), name="New links")
s.part("balancer", "balancer", (176, 158), (170, 136), name="Balancer")
s.part("redirects", "server", (330, 82), (76, 236), name="Redirects", note="many")
s.part("creates", "server", (330, 234), (264, 236), name="Link maker", note="a few")
s.part("cache", "cache", (486, 82), (76, 376), name="Cache", note="busy links")
s.part("copies", "database", (630, 82), (170, 376), name="Copies", note="for misses")
s.part("links", "database", (630, 234), (280, 376), name="Links", note="and counter")
s.wire("in1", "clicks", "balancer", points=[(70, 82), (108, 82), (108, 150), (133, 150)], narrow={"points": [(76, 96), (76, 126), (127, 126)]})
s.wire("in2", "makers", "balancer", points=[(86, 234), (108, 234), (108, 166), (133, 166)], narrow={"points": [(264, 96), (264, 126), (213, 126)]})
s.wire("to1", "balancer", "redirects", points=[(219, 150), (256, 150), (256, 82), (296, 82)], narrow={"points": [(127, 148), (76, 148), (76, 196)]})
s.wire("to2", "balancer", "creates", points=[(219, 166), (256, 166), (256, 234), (296, 234)], narrow={"points": [(213, 148), (264, 148), (264, 196)]})
s.wire("hit", "redirects", "cache", narrow={})
s.wire("miss", "redirects", "copies", points=[(330, 42), (330, 20), (630, 20), (630, 43)], narrow={"points": [(110, 236), (170, 236), (170, 337)]})
s.wire("save", "creates", "links", narrow={"points": [(272, 312), (272, 337)]})
s.wire("follow", "links", "copies", points=[(630, 195), (630, 160)], narrow={"points": [(246, 376), (204, 376)]})
still(
    "Clicks stop at the cache. New links go to the main database. Each grows alone.",
    column(s.draw(now=["in1", "to1", "hit"], filled={"cache": 3})),
)
