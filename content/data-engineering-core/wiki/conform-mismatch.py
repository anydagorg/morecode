"""Sales and support each count customers in their own way, and the two reports don't join."""

from visuals import at, scene, step

BOUGHT = {"Germany": 1, "France": 1}
WROTE = {"DE": 1, "IT": 1}
assert not BOUGHT.keys() & WROTE.keys()  # no label is in both

s = scene(wide=(680, 216), narrow=(340, 254))
s.part("sales", "none", (150, 20), (74, 20), name="Sales report")
s.part("help", "none", (530, 20), (266, 20), name="Help desk report")
for i, (country, code) in enumerate((("Germany", "DE"), ("France", "IT"))):
    y, slim = 84 + i * 90, 84 + i * 100
    s.part(f"s{i}", "block", at(150, y, size=(180, 60), badge=(128, 0)), at(74, slim, size=(136, 60), badge=(0, 44)), name=country)
    s.part(f"h{i}", "block", at(530, y, size=(180, 60), badge=(-128, 0)), at(266, slim, size=(136, 60), badge=(0, 44)), name=code)
s.wire("try", "s0", "h0", points=[(248, 84), (432, 84)], narrow={"points": [(144, 84), (196, 84)]})


def count(n):
    return f"{n} customer" + ("s" if n != 1 else "")


def show(say, asked, **drawn):
    values = {f"s{i}": count(n) for i, n in enumerate(BOUGHT.values())}
    values |= {f"h{i}": count(n) if asked else "not asked" for i, n in enumerate(WROTE.values())}
    step(say, s.draw(values=values, **{"hidden": ["try"]} | drawn))


show("Sales calls a **customer** someone who has bought: one in Germany, one in France.", False, filled={"s0": 1, "s1": 1})
show("The help desk counts everyone who has written in, with country codes of its own.", True, filled={"h0": 1, "h1": 1})
show("Put side by side by country, nothing matches: `Germany` is not `DE`.", True, bad="try", hidden=[])
show(
    "Even with the names mended, the 1s count different things: **buyers** and **writers**.", True,
    badges={"s0": "bought", "s1": "bought", "h0": "wrote in", "h1": "wrote in"},
)
