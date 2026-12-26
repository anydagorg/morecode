"""Three models that read the raw table, and the same three behind a view that names the columns once."""

from visuals import at, column, scene, still

MODELS = ["daily_revenue", "customer_totals", "by_country"]


def side(view):
    s = scene(wide=(320, 384))
    s.part("raw", "block", at(160, 30, size=(200, 52)), name="raw_orders")
    if view:
        s.part("view", "block", at(160, 122, size=(200, 56)), name="clean_orders")
        s.wire("in", "raw", "view", points=[(160, 60), (160, 90)])
    source, y = ("view", 122) if view else ("raw", 30)
    for i, name in enumerate(MODELS):
        s.part(f"m{i}", "block", at(160, 218 + i * 66, size=(200, 52)), name=name)
    bottom = y + (32 if view else 30)
    s.wire("w0", source, "m0", points=[(160, bottom), (160, 188)])
    s.wire("w1", source, "m1", points=[(56, y), (36, y), (36, 284), (56, 284)])
    s.wire("w2", source, "m2", points=[(264, y), (284, y), (284, 350), (264, 350)])
    models = [f"m{i}" for i in range(len(MODELS))]
    wires = [f"w{i}" for i in range(len(MODELS))]
    values = {"raw": "now goods_total"} | dict.fromkeys(models, "reads total")
    if view:
        return s.draw(now="view", done=models, values=values | {"view": "gives total"})
    return s.draw(values=values, bad=models + wires)


still(
    "The source renames `total`. Without a view, three models have to change. With one, only the view does.",
    column(side(False), title="Models read the raw table", note="Three edits, and each one you miss is a wrong report."),
    column(side(True), title="A view in between", note="One edit, in the view. It still calls the column `total`."),
)
