"""One run of a part of the night's DAG: a task fails, is tried again, and what doesn't need it goes on."""

from visuals import at, scene, step

PAGES, A_MINUTE = 40_000 // 100, 60
PAYMENTS = -(-PAGES // A_MINUTE)  # minutes to read a day's payments
FAILS, DELAY = 2, 5  # minutes after 02:00, and between two tries
ORDERS, PRODUCTS, SALES, REVENUE, UNPAID = 5, 1, 5, 2, 2  # minutes each task takes
AGAIN = FAILS + DELAY
PAID = AGAIN + PAYMENTS
assert (PAGES, PAYMENTS, AGAIN, PAID) == (400, 7, 7, 14)
assert ORDERS + SALES + REVENUE == 12  # revenue is done then, failure or not
assert PAID + UNPAID == 16 and max(ORDERS, PAYMENTS) + UNPAID == 9  # what the failure cost its branch

s = scene(wide=(680, 290), narrow=(340, 406))
WIDE = {"products": (90, 48), "orders": (90, 144), "payments": (90, 240), "sales": (340, 96), "unpaid": (340, 208), "revenue": (590, 96)}
SLIM = {"products": (56, 56), "orders": (170, 56), "payments": (284, 56), "sales": (90, 186), "unpaid": (250, 186), "revenue": (90, 316)}
NAMES = {"products": "products", "orders": "orders", "payments": "payments", "sales": "sales", "unpaid": "unpaid orders", "revenue": "daily revenue"}
for id, name in NAMES.items():
    s.part(id, "block", at(*WIDE[id], size=(150, 60), badge=(0, -38)), at(*SLIM[id], size=(108 if id in ("products", "orders", "payments") else 140, 60), badge=(0, -40)), name=name)
s.part("clock", "clock", at(560, 208, value=(0, 42)), at(250, 316, value=(0, 42)))
s.wire("p_sales", "products", "sales", points=[(167, 48), (214, 48), (214, 84), (263, 84)], narrow={"points": [(56, 88), (56, 154)]})
s.wire("o_sales", "orders", "sales", points=[(167, 134), (214, 134), (214, 108), (263, 108)], narrow={"points": [(150, 88), (150, 124), (110, 124), (110, 154)]})
s.wire("o_unpaid", "orders", "unpaid", points=[(167, 154), (234, 154), (234, 196), (263, 196)], narrow={"points": [(190, 88), (190, 124), (230, 124), (230, 154)]})
s.wire("y_unpaid", "payments", "unpaid", points=[(167, 240), (214, 240), (214, 220), (263, 220)], narrow={"points": [(284, 88), (284, 154)]})
s.wire("s_rev", "sales", "revenue", points=[(417, 96), (513, 96)], narrow={"points": [(90, 218), (90, 284)]})


def show(say, minute, states, **drawn):
    done = [id for id, said in states.items() if said.startswith("done")]
    values = {"clock": f"02:{minute:02}"} | states
    step(say, s.draw(values=values, done=done, filled={id: 1 for id in done}, **drawn))


def done(minute):
    return f"done 02:{minute:02}"


WAIT = {"sales": "waits", "unpaid": "waits", "revenue": "waits"}
COPIES = ["products", "orders", "payments"]
show("A part of the night's run. The three copies need nothing before them, so they start **together**.", 0, dict.fromkeys(COPIES, "running") | WAIT, now=COPIES)
show(f"The payments API answers with an error. The task will be **tried again** in {DELAY} minutes.", FAILS, {"products": done(PRODUCTS), "orders": "running", "payments": f"again 02:{AGAIN:02}"} | WAIT, now="orders", bad="payments", badges={"payments": ("error", "bad")})
show("Orders are in. **Sales** needs no payments, so it starts. The error holds back only **unpaid orders**.", ORDERS, {"products": done(PRODUCTS), "orders": done(ORDERS), "payments": f"again 02:{AGAIN:02}", "sales": "running", "unpaid": "waits", "revenue": "waits"}, now=["sales", "p_sales", "o_sales"], bad="payments", badges={"payments": ("error", "bad")})
show("The second try is running. Meanwhile revenue has been built, as on any night.", PAID - 2, {"products": done(PRODUCTS), "orders": done(ORDERS), "payments": "second try", "sales": done(ORDERS + SALES), "unpaid": "waits", "revenue": done(ORDERS + SALES + REVENUE)}, now="payments")
show("It works. Now both inputs of **unpaid orders** are there, and it starts.", PAID, {"products": done(PRODUCTS), "orders": done(ORDERS), "payments": done(PAID), "sales": done(ORDERS + SALES), "unpaid": "running", "revenue": done(ORDERS + SALES + REVENUE)}, now=["unpaid", "o_unpaid", "y_unpaid"])
show("All six are done. The failure made one branch 7 minutes late, and the other not at all.", PAID + UNPAID, {"products": done(PRODUCTS), "orders": done(ORDERS), "payments": done(PAID), "sales": done(ORDERS + SALES), "unpaid": done(PAID + UNPAID), "revenue": done(ORDERS + SALES + REVENUE)})
