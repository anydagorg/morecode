"""A product is one row for everybody. Stock is one row for each shop that has it."""

from visuals import column, records, still

PRODUCTS = [("Candles", "€2.90"), ("Cake mix", "€3.40"), ("Lemonade", "€1.80")]
STOCK = [("Mill Lane", "Candles", 1), ("Mill Lane", "Cake mix", 8), ("Station", "Cake mix", 3), ("Harbour", "Candles", 6)]
assert {product for _, product, _ in STOCK} < {name for name, _ in PRODUCTS}
assert 3_000 * 5_000 == 15_000_000

still(
    "One row says what candles are. Another says how many of them Mill Lane has.",
    column(records(["product", "price"], PRODUCTS, now=0), title="Products: 5,000 rows", note="The same for every customer. It rarely changes."),
    column(records(["shop", "product", "count"], STOCK, focus="count", now=0), title="Stock: 15 million rows", note="One for each product in each shop. It changes with every order."),
)
