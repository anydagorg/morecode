"""Who gets which rights: people through roles, and each job through an account of its own."""

from visuals import column, records, still

PEOPLE = [["analyst", "sales, no names"], ["support", "its own country"], ["finance", "invoices"], ["engineer", "raw, when on call"]]
JOBS = [["loader", "write raw"], ["transform", "raw to warehouse"], ["dashboard", "read reports"], ["clean-up", "delete old files"]]

still(
    "Least privilege: each role of people and each job may do what its work needs, and nothing more.",
    column(
        records(["role", "may see"], PEOPLE),
        title="People, by role",
        note="Changing teams means changing roles.",
    ),
    column(
        records(["job", "may only"], JOBS),
        title="Jobs, one account each",
        note="No account is shared, and no key.",
    ),
)
