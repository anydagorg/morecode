"""Four kinds of change to `orders`, and what a pipeline sees of each."""

from visuals import column, records, still

GOODS, DELIVERY = 25, 6
assert GOODS + DELIVERY == 31

still(
    "Four changes to `orders`. Adding does no harm here. A new meaning spoils figures without any error.",
    column(
        records(
            ["Change", "At Quillby", "Pipeline"],
            [
                ["added", "gift_note", "unharmed"],
                ["renamed", "goods_total", "finds none"],
                ["retyped", "total: text", "may fail"],
                ["meaning", f"€{GOODS} → €{GOODS + DELIVERY}", "no error"],
            ],
            now=3,
        ),
        note="An added column is safe if the pipeline names what it takes. €31 is €25 of goods plus €6 of delivery.",
    ),
)
