"""Models that read other models: a graph, each built one with a test."""

from visuals import at, column, scene, still

s = scene(wide=(680, 210), narrow=(340, 330))
MODELS = {
    "raw_orders": ((110, 50), (86, 44), "as loaded"),
    "raw_customers": ((110, 160), (254, 44), "as loaded"),
    "clean_orders": ((340, 50), (86, 164), "test: id unique"),
    "clean_customers": ((340, 160), (254, 164), "test: id unique"),
    "daily_revenue": ((570, 50), (86, 284), "test: no gaps"),
    "customer_totals": ((570, 160), (254, 284), "test: not null"),
}
for name, (wide, narrow, _) in MODELS.items():
    s.part(name, "block", at(*wide, size=(160, 56)), at(*narrow, size=(154, 56)), name=name)
s.wire("a", "raw_orders", "clean_orders")
s.wire("b", "raw_customers", "clean_customers")
s.wire("c", "clean_orders", "daily_revenue")
s.wire("d", "clean_customers", "customer_totals")
s.wire("e", "clean_orders", "customer_totals", points=[(400, 86), (400, 105), (530, 105), (530, 124)], narrow={"points": [(140, 200), (140, 224), (220, 224), (220, 248)]})

still(
    "Raw tables are loaded, the others built by queries. An arrow: the second reads the first.",
    column(s.draw(values={name: said for name, (_, _, said) in MODELS.items()})),
)
