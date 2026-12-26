"""The whole design: files kept as sent, a star made from them a day at a time, and summaries made from the star."""

from visuals import at, column, scene, still

LINES, DAYS, SHOPS, CATEGORIES = 300_000, 1_000, 400, 20
assert LINES * DAYS == 300_000_000 and SHOPS * CATEGORIES == 8_000

s = scene(wide=(690, 334), narrow=(340, 478))
s.part("tills", "balancer", at(56, 56), at(52, 40), name="Tills", note="800 files")
s.part("raw", "file", at(206, 56), at(166, 40), name="Raw files", note="as sent")
s.part("pipe", "server", at(354, 56, badge=(0, -48)), at(284, 44), name="Pipeline", note="day by day")
s.part("lists", "file", at(206, 252), at(60, 372), name="Lists", note="3 sources")
s.part("report", "browser", at(354, 170), at(60, 250), name="Reports")
for i, (id, name) in enumerate([("sales", "shop_sales"), ("sums", "Summaries"), ("dims", "Dimensions"), ("offers", "offers")]):
    s.part(id, "block", at(582, 50 + i * 80, size=(200, 60), badge=(-148, -22)), at(244, 170 + i * 80, size=(180, 60), badge=(-146, 0)), name=name)
s.wire("send", "tills", "raw")
s.wire("read", "raw", "pipe", narrow={"points": [(194, 40), (250, 40)]})
s.wire("load", "pipe", "sales", points=[(388, 50), (474, 50)], narrow={"points": [(284, 119), (284, 132)]})
s.wire("sum", "sales", "sums", points=[(582, 82), (582, 98)], narrow={"points": [(200, 202), (200, 218)]})
s.wire("show", "sums", "report", points=[(474, 130), (436, 130), (436, 170), (396, 170)], narrow={"points": [(146, 250), (102, 250)]})
s.wire("words", "lists", "dims", points=[(234, 240), (440, 240), (440, 210), (474, 210)], narrow={"points": [(88, 362), (120, 362), (120, 330), (146, 330)]})
s.wire("plan", "lists", "offers", points=[(234, 274), (474, 274)], narrow={"points": [(88, 388), (120, 388), (120, 410), (146, 410)]})
still(
    "Lines go in a day at a time, and are checked against the tills. Everything else is made from them, or gives them words.",
    column(
        s.draw(
            now=["send", "read", "load", "sum"], filled={"sales": 1},
            values={"sales": "300M lines", "sums": "max 8,000 a day", "dims": "shared with web", "offers": "what was offered"},
            badges={"sales": ("checked", "done")},
        )
    ),
)
