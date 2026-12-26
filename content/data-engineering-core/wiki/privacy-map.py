"""One table of customers: who reads what from it, and whose data it is."""

from visuals import at, column, scene, still

s = scene(wide=(680, 290), narrow=(340, 440))
s.part("table", "block", at(340, 66, size=(200, 64), value=(0, 50)), at(170, 228, size=(240, 64), value=(0, 50)), name="customers")
s.part("analyst", "person", at(82, 66, value=(0, 74)), at(84, 56, value=(0, 74)), name="Analyst")
s.part("support", "person", at(598, 66, value=(0, 74)), at(256, 56, value=(0, 74)), name="Support, FR")
s.part("mia", "person", at(340, 196, beside=True), at(92, 368, beside=True), name="Mia")
s.part("ask", "none", at(470, 208), at(230, 374), name="“Delete my data”")
s.wire("a", "table", "analyst", points=[(232, 66), (132, 66)], narrow={"points": [(84, 188), (84, 146)]})
s.wire("s", "table", "support", points=[(448, 66), (548, 66)], narrow={"points": [(256, 188), (256, 146)]})
s.wire("m", "mia", "table", points=[(340, 162), (340, 132)], narrow={"points": [(92, 333), (92, 296)]})

still(
    "One table of personal data: each reader gets what their work needs, and Mia may ask to be taken out.",
    column(
        s.draw(
            values={"table": "names, emails", "analyst": "no names", "support": "French only"},
            now=["m", "mia"],
        )
    ),
)
