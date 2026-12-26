"""The three tables: every click, a row for each visit, and the numbers of each day."""

from visuals import at, column, scene, still

DAYS, COUNTRIES, DEVICES = 365, 10, 2
assert DAYS * COUNTRIES * DEVICES == 7_300

s = scene(wide=(680, 150), narrow=(340, 340))
s.part("clicks", "block", at(116, 76, size=(200, 80)), at(170, 50, size=(230, 72)), name="clicks")
s.part("sessions", "block", at(350, 76, size=(190, 80)), at(170, 170, size=(230, 72)), name="sessions")
s.part("days", "block", at(576, 76, size=(190, 80)), at(170, 290, size=(230, 72)), name="funnel_days")
s.wire("cut", "clicks", "sessions", points=[(218, 76), (253, 76)], narrow={"points": [(170, 88), (170, 132)]})
s.wire("count", "sessions", "days", points=[(447, 76), (479, 76)], narrow={"points": [(170, 208), (170, 252)]})
still(
    "3.2 billion clicks a year become 368 million sessions, and these 7,300 rows for a chart.",
    column(s.draw(filled={"clicks": 1}, values={"clicks": "row = one event", "sessions": "row = one visit", "days": "per day, country"})),
)
