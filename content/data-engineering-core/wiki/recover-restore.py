"""A week of wrong rows: stop the job, rebuild a copy from the version before, check it and swap."""

from datetime import date

from visuals import at, go, scene, step

DEPLOY, FOUND = date(2027, 3, 8), date(2027, 3, 15)
assert DEPLOY.strftime("%A") == FOUND.strftime("%A") == "Monday" and (FOUND - DEPLOY).days == 7
ORDERS = [40_000, 44_000, 44_000, 43_000, 41_000, 36_000, 32_000]  # Monday to Sunday
WEEK = sum(ORDERS) * 25
assert WEEK == 7_000_000

s = scene(wide=(680, 306), narrow=(340, 466))
s.part("raw", "table", at(72, 62, value=(0, 74)), at(70, 58, value=(0, 74)), name="raw_orders")
s.part("job", "server", at(248, 62, badge=(0, -48), value=(0, 74)), at(262, 58, badge=(-4, -46), value=(0, 74)), name="The job")
s.part("live", "block", at(540, 62, size=(190, 58), value=(0, 46)), at(92, 200, size=(160, 58), value=(0, 46)), name="sales")
s.part("copy", "block", at(540, 214, size=(190, 58), value=(0, 46), badge=(0, -38)), at(248, 338, size=(160, 58), value=(0, 46), badge=(0, -40)), name="sales_rebuilt")
s.part("shop", "database", at(248, 214, value=(0, 74)), at(70, 348, value=(0, 74)), name="Shop")
s.wire("in", "raw", "job", points=[(110, 62), (210, 62)], narrow={"points": [(108, 58), (224, 58)]})
s.wire("out", "job", "live", points=[(286, 62), (443, 62)], narrow={"points": [(232, 148), (232, 158), (132, 158), (132, 169)]})
s.wire("fill", "job", "copy", points=[(286, 62), (370, 62), (370, 214), (443, 214)], narrow={"points": [(300, 58), (322, 58), (322, 307)]})
s.wire("back", "live", "copy", points=[(600, 95), (600, 181)], narrow={"points": [(92, 231), (92, 266), (248, 266), (248, 307)]})
s.wire("cmp", "shop", "copy", points=[(286, 214), (443, 214)], narrow={"points": [(108, 338), (166, 338)]})
s.wire("swap", "copy", "live", points=[(480, 181), (480, 95)], narrow={"points": [(200, 307), (200, 286), (32, 286), (32, 231)]})
WIRES = ["in", "out", "fill", "back", "cmp", "swap"]


def show(say, on, job, live, copy="not made", shop=None, **drawn):
    values = {"raw": "as it arrived", "job": job, "live": live, "copy": copy, "shop": shop or "the source"}
    step(say, s.draw(hidden=[w for w in WIRES if w not in on], values=values, **drawn))


show("**15 March**: since its deploy on the 8th, the job has written wrong amounts, in old rows too.", ["in", "out"], "new version", "a week wrong", bad=["job", "live", "out"])
show("**Stop** first: pause the job, and tell the readers which figures not to trust.", ["in", "out"], "paused", "a week wrong", bad="live", badges={"job": ("stopped", "open")})
show("**Restore** into a copy: `sales` as it was on the 8th, before the first bad run.", ["back"], "fixed", "a week wrong", "as on 8 March", bad="live", now=["copy", "back"], moves=[go("back", tag="8 March")])
show("**Backfill**: the fixed job loads all that has arrived since then, from the raw orders.", ["in", "fill"], "fixed", "a week wrong", "up to 14 March", bad="live", now=["job", "fill"], filled={"copy": 1}, moves=[go("in", "fill", tag="7 days")])
show(f"**Check** the copy against the shop: last week adds up to €{WEEK:,} in both.", ["cmp"], "fixed", "a week wrong", f"€{WEEK:,}", f"€{WEEK:,}", bad="live", done=["copy", "cmp"], filled={"copy": 1}, badges={"copy": ("equal", "done")})
show("Then **swap** the copy in and start the nightly job again. Nobody saw a table half repaired.", ["in", "out", "swap"], "running", "right again", "swapped in", done=["live", "job", "swap"])
