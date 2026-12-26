"""Shops picked for Lea: by straight line first, then by the time it takes to drive there."""

from visuals import at, go, scene, step

HOUR, PACK = 60, 15
drive_max = HOUR - PACK
RADIUS, SPEED = 30, 40
assert drive_max == 45 and drive_max / 60 * SPEED == RADIUS
SHOPS = 3_000
# Of each shop: the straight line in km, and the drive in minutes.
NEAR = {"mill": ("Mill Lane", 4, 12), "station": ("Station", 9, 24), "airport": ("Airport", 14, 31), "harbour": ("Harbour", 3, 55)}
assert all(km <= RADIUS for _, km, _ in NEAR.values())
kept = [id for id, (_, _, minutes) in NEAR.items() if minutes <= drive_max]
assert kept == ["mill", "station", "airport"]
assert min(NEAR, key=lambda id: NEAR[id][1]) == "harbour"

s = scene(wide=(680, 330), narrow=(340, 440))
s.part("lea", "person", at(330, 178, value=(0, 72)), at(170, 220, value=(0, 72)), name="Lea")


def shop(id, wide, narrow, badge=None):
    s.part(id, "block", at(*wide, size=(124, 58), badge=badge), at(*narrow, size=(102, 58), badge=badge), name=NEAR[id][0])


shop("station", (80, 60), (170, 400))
shop("mill", (80, 178), (58, 400))
shop("airport", (80, 290), (282, 400))
shop("harbour", (600, 178), (170, 40), badge=(0, 52))
s.part("river", "none", (510, 300), (36, 172), name="river")
s.part("bridge", "none", (510, 66), (270, 172), name="bridge")
s.wire("water", "lea", "harbour", plain=True, width=30, points=[(450, 0), (450, 330)], narrow={"points": [(0, 136), (340, 136)]})
s.wire("w_station", "lea", "station", points=[(306, 160), (240, 160), (240, 60), (150, 60)], narrow={"points": [(170, 311), (170, 363)]})
s.wire("w_mill", "lea", "mill", points=[(306, 178), (150, 178)], narrow={"points": [(146, 220), (58, 220), (58, 363)]})
s.wire("w_airport", "lea", "airport", points=[(306, 196), (240, 196), (240, 290), (150, 290)], narrow={"points": [(194, 230), (282, 230), (282, 363)]})
s.wire("w_harbour", "lea", "harbour", points=[(330, 140), (330, 40), (600, 40), (600, 141)], narrow={"points": [(194, 206), (318, 206), (318, 40), (229, 40)]})
roads = {id: f"w_{id}" for id in NEAR}
km = {id: f"{line} km" for id, (_, line, _) in NEAR.items()}
minutes = {id: f"{drive} min" for id, (_, _, drive) in NEAR.items()}

step(
    f"There are {SHOPS:,} shops. **Which can reach Lea within the hour?**",
    s.draw(hidden=list(roads.values()), values={id: "?" for id in NEAR}),
)
step(
    f"First by **straight line**, which is cheap: {len(NEAR)} are within {RADIUS} km.",
    s.draw(hidden=list(roads.values()), values=km),
)
step(
    f"Packing takes {PACK} minutes of the hour, so {drive_max} are left to drive.",
    s.draw(hidden=list(roads.values()), values=km | {"lea": f"{drive_max} min left"}),
)
step(
    f"Now ask for the **driving time**, for these {len(NEAR)} and not for {SHOPS:,}.",
    s.draw(now=list(roads.values()), values=minutes | {"lea": f"{drive_max} min left"}, moves=[go(f"-{road}", ms=2200) for road in roads.values()]),
)
step(
    "Harbour is the closest on the map, but its road goes round: **55 minutes**.",
    s.draw(bad=["harbour", roads["harbour"]], values=minutes | {"lea": f"{drive_max} min left"}, badges={"harbour": ("too slow", "bad")}),
)
step(
    "Three shops can deliver. **The straight line finds them, the road decides.**",
    s.draw(filled={id: 1 for id in kept}, bad=roads["harbour"], values=minutes | {"lea": f"{len(kept)} shops"}, badges={"harbour": ("too slow", "bad")}),
)
