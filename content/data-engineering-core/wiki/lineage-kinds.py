"""One table's catalog entry, sorted by who can know each fact: the database, the runs, a person."""

from visuals import column, records, still

FACTS = [
    ["technical", "key", "a number"],
    ["technical", "country", "text"],
    ["operational", "last load", "02:31"],
    ["operational", "queries", "410/month"],
    ["business", "one row", "a version"],
    ["business", "owner", "data team"],
]
assert {kind for kind, _, _ in FACTS} == {"technical", "operational", "business"}

still(
    "The database knows the technical facts, runs and queries leave the next, people write the last.",
    column(records(["kind", "fact", "value"], FACTS), title="warehouse.customers", note="The figures are assumed."),
)
