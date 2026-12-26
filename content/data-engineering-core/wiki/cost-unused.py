"""Three tables that nobody read for 90 days, and three different answers."""

from datetime import date

from visuals import column, records, still

TODAY = date(2027, 4, 9)
YEARLY, OLD = (TODAY - date(2027, 1, 4)).days, (TODAY - date(2026, 9, 2)).days
assert (YEARLY, OLD) == (95, 219) and min(YEARLY, OLD) > 90

still(
    "Three tables unread for over 90 days: one is an old export, one has no owner, and one is read once a year.",
    column(
        records(
            ["table", "days", "needed by"],
            [["scratch.customers", f"{OLD}", "nobody"], ["year_totals", f"{YEARLY}", "finance"], ["clicks_test", "120", "no owner"]],
            done=1,
            bad=0,
            now=2,
        ),
        title="Days not read",
        note="`year_totals` is read each January.",
    ),
    column(
        records(["ask", "it tells you"], [["query history", "who read it, lately"], ["lineage", "what is built on it"], ["the owner", "what it is for"]]),
        title="Before you delete",
        note="Then hide it for a while first.",
    ),
)
