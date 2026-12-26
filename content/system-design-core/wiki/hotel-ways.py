"""Three ways to keep two bookings off one room, and when each is right."""

from visuals import at, column, scene, still


def way(title, note, first, second, wire, badge, row="database", **marks):
    s = scene(wide=(214, 268))
    for i, (name, does) in enumerate((("Ines", first), ("Viktor", second))):
        s.part(f"g{i}", "block", at(52 + i * 110, 34, size=(100, 56)), name=name)
    s.part("row", row, at(107, 176, badge=(0, 72)), name="Friday's row")
    for i in range(2):
        x, end = 52 + i * 110, 92 + i * 30
        s.wire(f"w{i}", f"g{i}", "row", points=[(x, 70), (x, 104), (end, 104), (end, 137)])
    return column(s.draw(values={"g0": first, "g1": second}, badges={"row": badge}, **wire, **marks), title=title, note=note)


still(
    "Viktor comes second in all three. What happens to him differs.",
    way("Version number", "He reads again and tries again. Right when two bookings rarely meet.", "finds v7", "finds v8", {"now": "w0", "bad": "w1"}, ("our pick", "done")),
    way("Lock, then read", "He waits, then reads the new count. Right when many want one night.", "locks it", "waits", {"now": "w0", "open": "w1"}, "locked"),
    way("Rule on the table", "His write gets an error. Right as a guard under either of the others.", "takes 1", "refused", {"now": "w0", "bad": "w1"}, "count ≥ 0"),
)
