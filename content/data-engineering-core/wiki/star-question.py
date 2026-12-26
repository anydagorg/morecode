"""How much ink did Germany buy in November? Three filters on dimensions, then one sum."""

from calendar import monthrange

from visuals import at, go, scene, step

SALES_A_DAY, DAYS, CATEGORIES, COUNTRIES, EACH = 100_000, 1_000, 20, 10, 10  # € a sale; all of it spread evenly
november = monthrange(2026, 11)[1]
left = [SALES_A_DAY * DAYS, SALES_A_DAY * november]
left.append(left[-1] // CATEGORIES)
left.append(left[-1] // COUNTRIES)
assert left == [100_000_000, 3_000_000, 150_000, 15_000] and left[-1] * EACH == 150_000
assert (november, 5_000 // CATEGORIES, 2_000_000 // COUNTRIES) == (30, 250, 200_000)

s = scene(wide=(680, 292), narrow=(340, 292))
DIMS = [("date", "November"), ("product", "Ink"), ("customer", "Germany")]
s.part("sales", "block", at(340, 180, size=(620, 58)), at(170, 180, size=(320, 58)), name="rows of sales left")
s.part("sum", "block", at(340, 262, size=(300, 56)), at(170, 262, size=(320, 56)), name="revenue, added up")
for i, (id, _) in enumerate(DIMS):
    x, slim = 110 + i * 230, 58 + i * 112
    s.part(id, "table", at(x, 60, badge=(0, -44)), at(slim, 60, badge=(0, -44)), name=id)
    s.wire(f"w{i}", id, "sales", points=[(x, 114), (x, 143)], narrow={"points": [(slim, 114), (slim, 143)]})
s.wire("add", "sales", "sum", points=[(340, 213), (340, 230)], narrow={"points": [(170, 213), (170, 230)]})
wires = [f"w{i}" for i in range(3)]


def ask(say, filters, lit=None, answer="?", **drawn):
    step(
        say,
        s.draw(
            now=lit, hidden=[w for w in wires[filters:]] + ([] if answer != "?" else ["add"]), values={"sales": f"{left[filters]:,}", "sum": answer},
            badges={id: word for id, word in DIMS[:filters]}, **drawn,
        ),
    )


ask("**How much ink did Germany buy in November 2026?** We begin with all the sales.", 0)
ask("`date` finds the **30 days** of November. Only their sales stay: 3 million.", 1, "w0", moves=[go("w0", tag="30 days")])
ask("`product` finds the **250 products** in Ink. One sale in 20 stays.", 2, "w1", moves=[go("w1", tag="250 keys")])
ask("`customer` finds the **200,000 people** in Germany. One sale in 10 stays.", 3, "w2", moves=[go("w2", tag="200,000 keys")])
ask("Now add up `revenue`: 15,000 sales of €10 on average make **€150,000**.", 3, "add", "€150,000", filled={"sum": 1}, moves=[go("add")])
