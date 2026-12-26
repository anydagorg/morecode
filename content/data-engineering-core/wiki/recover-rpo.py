"""A nightly backup, a failure in the afternoon and the way back: what was lost, and how long it took."""

from visuals import at, column, scene, still

BACKUP, LOST, BACK = 2, 14, 17  # o'clock on one Tuesday, assumed
RPO, RTO = 24, 4  # hours, as agreed
assert LOST - BACKUP == 12 <= RPO and BACK - LOST == 3 <= RTO

s = scene(wide=(680, 232), narrow=(340, 420))
s.part("copy", "clock", at(84, 62, value=(0, 40)), at(80, 36, value=(96, 0)))
s.part("fail", "clock", at(428, 62, value=(0, 40)), at(80, 196, value=(96, 0)))
s.part("up", "clock", at(600, 62, value=(0, 40)), at(80, 312, value=(96, 0)))
s.part("rpo", "block", at(256, 188, size=(250, 56)), at(90, 384, size=(150, 52)), name=f"RPO: {RPO} h")
s.part("rto", "block", at(522, 188, size=(200, 56)), at(250, 384, size=(150, 52)), name=f"RTO: {RTO} h")
s.wire("lost", "copy", "fail", label=f"{LOST - BACKUP} h lost", points=[(112, 62), (400, 62)], narrow={"points": [(80, 74), (80, 162)], "label_at": (96, 120)})
s.wire("down", "fail", "up", label=f"{BACK - LOST} h down", points=[(456, 62), (572, 62)], narrow={"points": [(80, 232), (80, 278)], "label_at": (96, 254)})

still(
    "The loss is counted back to the last backup, and the time down forward to the return. Times are assumed.",
    column(
        s.draw(
            values={"copy": "02:00 backup", "fail": "14:00 fails", "up": "17:00 back", "rpo": "most to lose", "rto": "most to be down"},
            bad="lost",
        )
    ),
)
