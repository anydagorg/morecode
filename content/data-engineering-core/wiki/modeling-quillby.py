"""Order 1042 and the size of Quillby's tables: the numbers this section goes on using."""

from datetime import date

from visuals import column, records, still

LINES = [("pen", 2, 15), ("ink", 1, 8), ("pad", 4, 3)]
revenue = [quantity * price for _, quantity, price in LINES]
assert revenue == [30, 8, 12] and sum(revenue) == 50
YEARS = (date(2034, 1, 1) - date(2024, 1, 1)).days  # the date table: ten years, most of them ahead
assert YEARS == 3_653
DAYS, SALES_A_DAY = 1_000, 100_000
assert DAYS * SALES_A_DAY == 100_000_000

still(
    "Order 1042 is three sales, €50 in all. Quillby keeps 100 million sales like these.",
    column(
        records(
            ["product", "sold", "price", "revenue"],
            [[name, quantity, f"€{price}", f"€{total}"] for (name, quantity, price), total in zip(LINES, revenue)],
        ),
        title="Order 1042",
        note="Ana, in Germany, on Monday 2 November 2026.",
    ),
    column(
        records(["table", "rows"], [["sales", "100M"], ["customer", "2M"], ["product", "5,000"], ["date", "3,653"]], now=0),
        title="Quillby's tables",
        note="Assumptions, as in Foundations. The dates go to 2033.",
    ),
)
