"""The map of the subject: a bike listed on Cranklet gets a price from a model, and once sold it is one
more example the model learns from."""

from visuals import at, go, scene, step

s = scene(wide=(680, 260), narrow=(340, 370))
s.part("seller", "person", at(60, 70), at(60, 70), name="Seller")
s.part("listing", "phone", at(330, 70, badge=(0, -46)), at(250, 70, badge=(0, -46)), name="Listing")
s.part("price", "server", at(600, 70, badge=(0, -46)), at(60, 250, badge=(84, -40)), name="Price model")
s.part("sold", "table", at(330, 200, badge=(-110, 0)), at(250, 250, badge=(0, 84)), name="Sold bikes")
s.wire("list", "seller", "listing")
s.wire("ask", "listing", "price", narrow={"points": [(220, 132), (220, 170), (60, 170), (60, 210)]})
s.wire("sell", "listing", "sold", narrow={"points": [(270, 132), (270, 210)]})
s.wire("learn", "sold", "price", points=[(374, 200), (600, 200), (600, 134)], narrow={"points": [(206, 250), (104, 250)]})

step("A seller lists a city bike on **Cranklet**. It is 4 years old.", s.draw(now=["seller", "list"], moves=[go("list", tag="4 years")]))
step(
    "The **price model** suggests €460 for it, learned from the bikes that sold before.",
    s.draw(now=["ask", "price"], badges={"price": "€460"}, moves=[go("ask", round=True)]),
)
step(
    "It sells for €450. The bike, its age and its price are one more of the **sold bikes**.",
    s.draw(now=["sell", "sold"], badges={"listing": ("sold, €450", "done"), "sold": "+1 example"}, moves=[go("sell", tag="€450")]),
)
step(
    "The model is trained again on the sold bikes, so its next prices follow what bikes sell for now.",
    s.draw(now=["learn", "price"], badges={"price": ("trained again", "done")}, moves=[go("learn")]),
)
