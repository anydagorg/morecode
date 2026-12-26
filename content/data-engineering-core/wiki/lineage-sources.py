"""Three places a tool can learn lineage from, and what each of them can't see."""

from visuals import column, records, still

SOURCES = [
    ["code", "ref, source", "typed names"],
    ["tasks", "job in, out", "silent jobs"],
    ["queries", "by hand too", "downloads"],
]

still(
    "Lineage from code, from tasks and from queries. Each sees a part, so a missing arrow proves nothing.",
    column(records(["from", "sees", "misses"], SOURCES), title="Three places to look", note="Code as in dbt, tasks as in OpenLineage."),
)
