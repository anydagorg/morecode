"""Three hundred screens: each asks the database, or all share one answer."""

from visuals import at, column, scene, still

SCREENS, EVERY, LIMIT, KEEP, ANSWERS = 300, 5, 100, 2, 11
assert SCREENS / EVERY == 60 and SCREENS > LIMIT
assert ANSWERS / KEEP == 5.5


def draw(shared):
    s = scene(wide=(320, 250))
    s.part("screens", "browser", at(60, 56, badge=(0, -44)), name="300 screens")
    s.part("db", "database", at(262, 190 if shared else 56, badge=(0, -46)), name="live_minutes")
    if shared:
        s.part("api", "server", at(262, 56), name="API")
        s.wire("ask", "screens", "api", points=[(102, 56), (226, 56)])
        s.wire("fill", "api", "db", points=[(262, 114), (262, 140)])
        s.part("say", "none", (110, 176), name="5.5 a second", note="11 answers, every 2 s")
        return s.draw(now=["ask", "fill"], badges={"screens": "60 a second"})
    s.wire("ask", "screens", "db", points=[(102, 56), (226, 56)])
    s.part("say", "none", (160, 176), name="300 connections", note="default limit: 100")
    return s.draw(bad="ask", badges={"screens": "60 a second"})


still(
    "One answer for all countries together and one for each of the ten: 11 questions every 2 seconds, however many ask.",
    column(draw(False), title="Each asks the database"),
    column(draw(True), title="All share an answer"),
)
