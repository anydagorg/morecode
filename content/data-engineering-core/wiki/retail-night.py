"""Friday, 02:00: Thursday's files become rows of `shop_sales`, and those become the summaries."""

from visuals import at, go, scene, step

TILLS, LINES = 800, 300_000
assert TILLS * 125 * 3 == LINES

s = scene(wide=(680, 292), narrow=(340, 470))
s.part("tills", "balancer", at(56, 70), at(64, 44), name="800 tills")
s.part("raw", "file", at(216, 70, badge=(0, -44)), at(210, 44, badge=(72, 0)), name="Raw files", note="kept as sent")
s.part("keys", "server", at(376, 70, badge=(0, -48)), at(226, 184, badge=(66, 8)), name="Pipeline")
s.part("sales", "block", at(576, 70, size=(180, 64), badge=(-20, 50)), at(92, 200, size=(150, 64), badge=(20, 48)), name="shop_sales")
s.part("sums", "block", at(576, 216, size=(180, 64), badge=(0, 44)), at(92, 336, size=(160, 64), badge=(0, 48)), name="Summaries")
s.part("report", "browser", at(300, 210), at(262, 330), name="Reports", note="at 07:00")
s.wire("send", "tills", "raw")
s.wire("read", "raw", "keys", narrow={"points": [(218, 120), (218, 144)]})
s.wire("load", "keys", "sales", narrow={"points": [(192, 192), (175, 192)]})
s.wire("sum", "sales", "sums", points=[(640, 106), (640, 180)], narrow={"points": [(34, 236), (34, 300)]})
s.wire("show", "sums", "report", points=[(482, 210), (342, 210)], narrow={"points": [(176, 330), (220, 330)]})
OLD = {"sales": "up to Wednesday", "sums": "up to Wednesday"}
step("Thursday evening. The shops close, and each till **sends one file**: its lines and its own total.", s.draw(now="send", values=OLD, moves=[go("send", tag="till 118-2")]))
step("The files are **kept exactly as they came**. Whatever goes wrong later, Thursday can be read again.", s.draw(values=OLD, badges={"raw": ("800 files", "done")}))
step("At 02:00 the pipeline **turns codes into keys**: the till wrote `3F2`, the row gets promotion 2.", s.draw(now="read", values=OLD, moves=[go("read", tag="3F2")], badges={"keys": "3F2 → 2"}))
step(
    "It writes **Thursday as one piece**: whatever rows Thursday had go, and 300,000 come in.",
    s.draw(now="load", values=OLD | {"sales": "up to Thursday"}, badges={"sales": ("300,000 rows", "done")}, moves=[go("load", tag="Thursday")]),
)
step(
    "Thursday's summaries are added up **from those same rows**, and the reports open at 07:00.",
    s.draw(now=["sum", "show"], values={"sales": "up to Thursday", "sums": "up to Thursday"}, moves=[go("sum", "show", tag="Thursday", ms=2400)]),
)
