"""Rows of one day in `shop_sales`, and in three summaries of it."""

from visuals import bars, column, still

LINES, SHOPS, KINDS, CATEGORIES, PRODUCTS = 300_000, 400, 450, 20, 5_000
by_product, by_category = SHOPS * KINDS, SHOPS * CATEGORIES
assert (by_product, by_category) == (180_000, 8_000)
assert round(LINES / by_product, 1) == 1.7 and LINES / by_category == 37.5 and LINES / PRODUCTS == 60

still(
    "Rows of one day. That a shop sells 450 different products a day is an assumption.",
    column(
        bars(
            ("The lines themselves", LINES, "300,000", "table"),
            ("By product, shop and day", by_product, "180,000", "table"),
            ("By category, shop and day", by_category, "at most 8,000", "table", "now"),
            ("By product and day", PRODUCTS, "at most 5,000", "table", "now"),
        )
    ),
)
