"""One ad with 4,000 clicks a second: all in one part of the log, or spread by view id."""

from visuals import at, column, scene, still

PEAK, PARTS, CAN, BUSY = 15_000, 30, 1_000, 4_000
others = round((PEAK - BUSY) / PARTS)
share = round(BUSY / PARTS)
assert (others, share) == (367, 133)
assert others + share == 500 == PEAK // PARTS
crowded = others + BUSY
assert crowded == 4_367 > 4 * CAN
NAMES = ["Part 11", "Part 12", "Part 13"]
XS = [51, 155, 259]


def split(title, note, loads, badge, wires, **marks):
    s = scene(wide=(310, 230))
    s.part("ad", "block", at(155, 34, size=(150, 58)), name="Cup final ad")
    for i, name in enumerate(NAMES):
        s.part(f"p{i}", "block", at(XS[i], 156, size=(94, 58), badge=(0, 52)), name=name)
    for i in wires:
        x = 155 + (i - 1) * 40
        points = [(155, 71), (155, 119)] if i == 1 else [(x, 71), (x, 95), (XS[i], 95), (XS[i], 119)]
        s.wire(f"w{i}", "ad", f"p{i}", points=points)
    values = {"ad": "4,000 a second"} | {f"p{i}": f"{n:,}" for i, n in enumerate(loads)}
    return column(s.draw(values=values, badges={"p1": badge}, **marks), title=title, note=note)


still(
    "Clicks a second, at the peak. One part of the log takes 1,000.",
    split(
        "Parts by ad", "All clicks of one ad are together. Part 12 gets over four times its limit.",
        [others, crowded, others], ("too many", "bad"), [1], bad=["w1", "p1"],
    ),
    split(
        "Busy ads by view", "Its clicks go to all 30 parts. A repeat still meets the first one.",
        [others + share] * 3, ("half full", "done"), [0, 1, 2], now=["w0", "w1", "w2"],
    ),
)
