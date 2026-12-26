"""Bringing a year of clicks to one server, or the program to the ten machines that have them."""

from visuals import at, column, scene, still

CLICKS, MACHINES, NETWORK, PROGRAM = 1.6e12, 10, 1.25e9, 10e6  # network bytes a second and program bytes are assumed
assert CLICKS / NETWORK == 1_280 and round(1_280 / 60) == 21
assert PROGRAM * MACHINES == 100e6 and CLICKS / MACHINES == 160e9


def drawing(icon, name, note, data):
    """`data` moves up to the one server, or else the program moves down to the machines."""
    s = scene(wide=(320, 262))
    s.part("one", icon, at(160, 42, beside=True), name=name, note=note)
    for i, (machine, holds) in enumerate((("machine 1", "160 GB"), ("machine 2", "160 GB"), ("8 more", "8 × 160 GB"))):
        x = 54 + i * 106
        s.part(f"m{i}", "block", at(x, 220, size=(100, 60)), name=machine)
        s.wire(f"w{i}", f"m{i}", "one", points=[(160, 184), (160, 88)] if i == 1 else [(x, 184), (x, 136), (150 + i * 10, 136), (150 + i * 10, 88)])
    held = {f"m{i}": text for i, text in enumerate(("160 GB", "160 GB", "8 × 160 GB"))}
    wires = ["w0", "w1", "w2"]
    if data:
        return s.draw(values=held, bad=wires)
    return s.draw(values=held, now=wires, back=wires, filled={"m0": 1, "m1": 1, "m2": 1})


still(
    "Ten machines have 160 GB of clicks each. Something has to travel: the clicks, or the program that counts them.",
    column(drawing("server", "One server", "1.25 GB/s", True), title="Move the data", note="1.6 TB cross the network. At an assumed 1.25 GB a second, that is 21 minutes."),
    column(drawing("file", "Program", "10 MB", False), title="Send the code", note="10 copies of an assumed 10 MB are 100 MB. Each machine reads its own disk."),
)
