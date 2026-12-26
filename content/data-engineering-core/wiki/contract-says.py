"""The contract of the shop's `orders`, between the shop's team and the data team."""

from visuals import column, records, still

still(
    "A contract for `orders`, kept as a file beside the shop's code. The names and limits are Quillby's own.",
    column(
        records(
            ["Part", "Promise"],
            [
                ["schema", "total in €, never empty"],
                ["meaning", "goods only, no delivery"],
                ["freshness", "new orders within 1 min"],
                ["owner", "the checkout team"],
                ["readers", "the data team"],
                ["changes", "told 2 weeks ahead"],
            ],
        ),
    ),
)
