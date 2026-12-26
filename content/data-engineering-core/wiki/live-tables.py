"""What the live numbers are made from, what is stored of them, and where the books are."""

from visuals import at, column, scene, still

s = scene(wide=(680, 236), narrow=(340, 440))
s.part("topic", "block", at(112, 60, size=(196, 76)), at(170, 48, size=(230, 68)), name="shop.public.orders")
s.part("known", "block", at(346, 60, size=(190, 76)), at(170, 150, size=(230, 68)), name="known orders")
s.part("live", "block", at(576, 60, size=(184, 76)), at(170, 252, size=(230, 68)), name="live_minutes")
s.part("books", "block", at(576, 180, size=(184, 76)), at(170, 378, size=(230, 68)), name="daily_revenue")
s.part("night", "none", (300, 172), (170, 320), name="the nightly run", note="from all orders")
s.wire("read", "topic", "known", points=[(212, 60), (249, 60)], narrow={"points": [(170, 84), (170, 114)]})
s.wire("count", "known", "live", points=[(443, 60), (482, 60)], narrow={"points": [(170, 186), (170, 216)]})
s.wire("build", "night", "books", points=[(380, 180), (482, 180)], narrow={"points": [(240, 326), (262, 326), (262, 342)]})
still(
    "The live numbers have three days, and lie beside the books. They are never mixed in one row.",
    column(s.draw(filled={"live": 1, "books": 1}, now=["read", "count"], values={"topic": "row = a change", "known": "row = an order", "live": "row = a minute", "books": "row = a day"})),
)
