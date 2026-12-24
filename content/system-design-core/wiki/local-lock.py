"""A crash in the middle of an order: with a lock and two databases, and with one transaction."""

from visuals import at, column, scene, still


def locked():
    s = scene(wide=(310, 270))
    s.part("api", "server", at(52, 126, badge=(6, -54)), name="Server")
    s.part("lock", "key", at(228, 34, beside=True), name="Lock")
    s.part("orders", "database", at(238, 124, 0.8), name="Orders")
    s.part("stock", "database", at(238, 218, 0.8), name="Stock")
    s.wire("a", "api", "lock", number=1, label="take", points=[(86, 112), (124, 112), (124, 34), (190, 34)], label_at=(154, 24))
    s.wire("b", "api", "orders", number=2, label="write", points=[(86, 126), (208, 126)], label_at=(154, 116))
    s.wire("c", "api", "stock", number=3, label="never", points=[(86, 140), (124, 140), (124, 218), (208, 218)], label_at=(154, 208))
    return column(
        s.draw(now=["a", "b"], bad="c", badges={"api": ("crashed", "bad")}),
        title="A lock and two databases",
        note="The order is saved, but its candles are still for sale. Something has to find and repair it.",
    )


def together():
    s = scene(wide=(310, 270))
    s.part("api", "server", at(52, 126, badge=(6, -54)), name="Server")
    s.part("db", "database", at(238, 126, badge=(0, 68)), name="Orders and stock")
    s.wire("a", "api", "db", label="transaction", points=[(86, 126), (204, 126)], label_at=(100, 114))
    return column(
        s.draw(open="a", badges={"api": ("crashed", "bad"), "db": ("undone", "done")}),
        title="One transaction",
        note="Without a commit the database undoes the lot. The cost: orders and stock have to live together.",
    )


still("The server crashes halfway through Lea's order.", locked(), together())
