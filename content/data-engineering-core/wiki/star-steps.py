"""The four steps of a dimensional design, taken for Quillby's sales."""

from visuals import at, scene, step

s = scene(wide=(680, 254), narrow=(340, 400))
s.part("table", "block", at(340, 32, size=(270, 54)), at(170, 32, size=(324, 54)), name="1 · process")
s.part("row", "block", at(340, 96, size=(270, 54)), at(170, 92, size=(324, 54)), name="2 · one row is")
DIMENSIONS, FACTS = ["date", "product", "customer", "promotion"], ["quantity", "revenue", "cost"]
for i in range(4):
    left = i % 2 == 0
    y = [96, 160][i // 2] + 32 * (i // 2)
    s.part(f"d{i}", "block", at(86 if left else 594, y, size=(148, 54)), at(88 + i % 2 * 164, 182 + i // 2 * 60, size=(160, 54)), name="3 · dimension")
    ends = [(197, y), (168, y)] if left else [(483, y), (512, y)]
    s.wire(f"w{i}", "row", f"d{i}", points=ends, plain=True, narrow=False)
for i in range(3):
    s.part(f"f{i}", "block", at(248 + i * 92, 192, size=(88, 54)), at(61 + i * 109, 342, size=(105, 54)), name="4 · fact")
wires = [f"w{i}" for i in range(4)]
GRAIN = "product in order"


def design(say, done, now, full=()):
    values = {"table": "sales" if done > 0 else "which one?", "row": GRAIN if done > 1 else "?"}
    values |= {f"d{i}": name if done > 2 else "?" for i, name in enumerate(DIMENSIONS)}
    values |= {f"f{i}": name if done > 3 else "?" for i, name in enumerate(FACTS)}
    step(say, s.draw(values=values, filled=dict.fromkeys(full, 1), hidden=() if done > 2 else wires, now=now))


design("What do we model? Not a department: **something that happens**, and can be measured.", 0, [])
design("**1. The process.** At Quillby, customers buy. We call the table `sales`.", 1, [], ["table"])
design("**2. The grain.** One row is one product in one order. All that follows depends on it.", 2, [], ["row"])
design("**3. The dimensions.** What has one value for such a row? When, what, who, which offer.", 3, wires, ["d0", "d1", "d2", "d3"])
design("**4. The facts.** What do we measure for such a row? Only numbers of that one product.", 4, [], ["f0", "f1", "f2"])
