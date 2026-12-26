"""Which columns of two of the shop's tables say something about a person, tagged where they are made."""

from visuals import column, records, still

CUSTOMERS = [
    ["name", "who, alone"],
    ["email", "who, alone"],
    ["customer_id", "who, with our data"],
    ["birth_date", "who, with others"],
    ["city", "who, with others"],
]
ORDERS = [
    ["note", "their phone"],
    ["customer_id", "who, with our data"],
    ["order_id", "who, with our data"],
    ["total", "what they spent"],
    ["placed_at", "when they bought"],
]
assert len(CUSTOMERS) == len(ORDERS) == 5

still(
    "Every column here is tagged `personal`: it says who a row is about, or something about that person.",
    column(
        records(["column", "tells"], CUSTOMERS, now=[0, 1]),
        title="shop.customers",
        note="Name or email: enough alone.",
    ),
    column(
        records(["column", "tells"], ORDERS, now=0),
        title="shop.orders",
        note="No name, still personal.",
    ),
)
