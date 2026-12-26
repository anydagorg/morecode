"""Who may open a file: people listed in the file's row, or a row for each share."""

from visuals import column, records, still

SHARES = {"harbour.mov": ["Tomas", "Mia"], "notes.txt": ["Mia"], "poster.png": ["Tomas"], "budget.xlsx": ["Mia"]}
listed = [(file, ", ".join(people)) for file, people in SHARES.items()]
rows = sorted((person, file) for file, people in SHARES.items() for person in people)
mine = [i for i, (person, _) in enumerate(rows) if person == "Tomas"]
assert mine == [3, 4] and [rows[i][1] for i in mine] == ["harbour.mov", "poster.png"]

still(
    "Tomas opens the app. Which files are shared with Tomas?",
    column(
        records(["file", "people"], listed, focus="people"),
        title="A list in the file's row", note="The answer can be in any row, so every row is read.",
    ),
    column(
        records(["person", "file"], rows, focus="person", now=mine),
        title="A row for each share", note="The rows of one person are next to each other, and the key finds them.",
    ),
)
