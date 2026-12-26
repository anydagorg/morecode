"""A wall screen that asks every minute all night keeps a warehouse billed by time awake."""

from visuals import at, go, scene, step

HOUR = 10 * 0.30  # a warehouse the size of 10 machines, assumed: €3 an hour
EVERY, SUSPEND, QUERY = 60, 600, 2  # seconds between refreshes, before it suspends, of a query
HOURS = 14  # 18:00 to 08:00
RUNS = HOURS * 3600 // EVERY
NIGHT, STOPPED = HOURS * HOUR, SUSPEND / 3600 * HOUR
assert EVERY < SUSPEND and (RUNS, RUNS * QUERY // 60, NIGHT, STOPPED) == (840, 28, 42.0, 0.5)
assert (30 * NIGHT, 30 * STOPPED) == (1260, 15)
# Billed by bytes at an assumed €5 a TB instead: two columns of one day of clicks, or of the year.
ONE_DAY, YEAR = 216, 78_800  # MB
assert [round(RUNS * mb * 5 / 1e6, 2) for mb in (ONE_DAY, YEAR)] == [0.91, 330.96]

s = scene(wide=(680, 210), narrow=(340, 380))
s.part("screen", "browser", at(120, 90, value=(0, 74)), at(170, 56, value=(0, 74)), name="Wall screen")
s.part("wh", "server", at(520, 90, badge=(0, -54), value=(0, 74)), at(170, 270, badge=(84, -30), value=(0, 74)), name="Warehouse")
s.wire("ask", "screen", "wh", points=[(162, 80), (486, 80)], narrow={"points": [(170, 148), (170, 228)]})


def show(say, screen, warehouse, **drawn):
    step(say, s.draw(values={"screen": screen, "wh": warehouse}, **drawn))


show("**18:00**. The office empties, but the wall screen still asks every minute.", "18:00", "on, €3 an hour", now="ask", moves=[go("ask", tag="2 s query")])
show("**18:01**, and every minute after. It is never idle for 10 minutes, so it **never suspends**.", "18:01", "still on", now="ask", moves=[go("ask", tag="again")])
show(f"**08:00**: {RUNS} queries, {RUNS * QUERY // 60} minutes of work, and **{HOURS} hours** billed: €{NIGHT:.0f} for the night.", "08:00", f"{HOURS} h: €{NIGHT:.0f}", bad=["wh", "ask"], badges={"wh": ("never slept", "bad")})
show(f"Now stop the refresh at 18:00: the warehouse suspends at 18:10, for **€{STOPPED:.2f}**.", "off at night", "suspended", done="wh", badges={"wh": ("18:10", "done")}, hidden=["ask"])
