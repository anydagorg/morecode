"""One DAG for everything, or two that are joined by the table that one writes and the other waits for."""

from visuals import at, column, scene, still


def chain(split):
    s = scene(wide=(320, 420 if split else 312))
    tasks = [("copy", "copy orders", 36), ("sales", "sales", 112)]
    low = 280 if split else 188
    tasks += [("revenue", "daily revenue", low), ("report", "finance report", low + 76)]
    for id, name, y in tasks:
        s.part(id, "block", at(160, y, size=(190, 54)), name=name)
    s.wire("a", "copy", "sales", points=[(160, 67), (160, 81)])
    s.wire("b", "revenue", "report", points=[(160, low + 31), (160, low + 45)])
    if split:
        s.part("table", "table", at(160, 196, beside=True), name="sales", note="updated")
        s.wire("write", "sales", "table", points=[(160, 143), (160, 168)])
        s.wire("start", "table", "revenue", points=[(160, 224), (160, 249)])
    else:
        s.wire("next", "sales", "revenue", points=[(160, 143), (160, 157)])
    owners = {id: "data team" for id, _, _ in tasks}
    if split:
        owners |= {"revenue": "finance", "report": "finance"}
    return s.draw(values=owners, now=["table", "write", "start"] if split else None)


still(
    "The same four tasks as one DAG, and as two that a table joins: finance's starts when `sales` is updated.",
    column(chain(False), title="One DAG", note="One schedule and one owner. A change to any part is a change to all."),
    column(chain(True), title="Two DAGs, joined by data", note="Each has its own owner. No clock time ties the second to the first."),
)
