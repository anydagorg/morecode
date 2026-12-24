"""Lea's order, from her phone to her door, against the hour that was promised."""

from visuals import at, column, scene, still

ORDERED, PACK, DRIVE = 19 * 60 + 10, 15, 12
packed = ORDERED + PACK
there = packed + DRIVE
assert there - ORDERED == 27 < 60


def clock(minutes):
    return f"{minutes // 60}:{minutes % 60:02}"


assert (clock(packed), clock(there), clock(ORDERED + 60)) == ("19:25", "19:37", "20:10")

s = scene(wide=(680, 150), narrow=(340, 360))
s.part("lea", "phone", at(60, 56, value=(0, 72)), at(80, 44, value=(74, 0)), name="Lea")
s.part("shop", "block", at(262, 56, size=(140, 62)), at(80, 156, size=(140, 62)), name="Mill Lane")
s.part("rider", "person", at(450, 56, value=(0, 72)), at(80, 264, value=(0, 72)), name="Rider")
s.part("door", "block", at(606, 56, size=(124, 62)), at(264, 264, size=(124, 62)), name="Her door")
s.wire("order", "lea", "shop")
s.wire("pack", "shop", "rider")
s.wire("drive", "rider", "door")
still(
    "Ordered at 19:10 and promised by 20:10. It arrives at 19:37.",
    column(
        s.draw(
            now=["order", "pack", "drive"], filled={"door": 1},
            values={"lea": clock(ORDERED), "shop": f"{PACK} min to pack", "rider": f"{DRIVE} min", "door": clock(there)},
        )
    ),
)
