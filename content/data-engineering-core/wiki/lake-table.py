"""A table format: the files in the folder, and the log that says which of them are the table."""

from visuals import column, records, still

LOG = [(1, ["sun"], []), (2, ["mon-1", "mon-2", "mon-3", "mon-4"], []), (3, ["sun-fixed"], ["sun"])]
table = []
for _, added, removed in LOG:
    table = [f for f in table if f not in removed] + added
files = ["sun", "sun-fixed", "mon-1", "mon-2", "mon-3", "mon-4"]
assert sorted(table) == sorted(files[1:]) and len(table) == 5

still(
    "The folder holds 6 files. The log says that 5 of them are the table now: `sun` was removed.",
    column(
        records(
            ["file", "in table"],
            [[f, "yes" if f in table else "no"] for f in files],
            bad=0,
            notes={0: "removed"},
        ),
        title="Data files",
        note="Ordinary files. The old Sunday file is still on disk.",
    ),
    column(
        records(["version", "adds", "removes"], [["1", "sun", "—"], ["2", "mon-1 to 4", "—"], ["3", "sun-fixed", "sun"]], now=2),
        title="The log",
        note="One entry for each commit. Read in order, they give the table.",
    ),
)
