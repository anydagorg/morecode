"""Which columns of two of the shop's tables say something about a person, tagged where they are made."""

from visuals import column, records, still

CUSTOMERS = [
    ["name", "by itself"],
    ["email", "by itself"],
    ["customer_id", "with our data"],
    ["birth_date", "with others"],
    ["city", "with others"],
]
ORDERS = [
    ["note", "a phone number"],
    ["customer_id", "with our data"],
    ["order_id", "with our data"],
    ["total", "what they spent"],
    ["placed_at", "when they bought"],
]
assert len(CUSTOMERS) == len(ORDERS) == 5

still(
    "Every column here is tagged `personal`: some tell who by themselves, the rest together with other data.",
    column(
        records(["column", "tells"], CUSTOMERS, now=[0, 1]),
        title="shop.customers",
        note="A name or an email is enough on its own.",
    ),
    column(
        records(["column", "tells"], ORDERS, now=0),
        title="shop.orders",
        note="No name here, and still personal data.",
    ),
)
