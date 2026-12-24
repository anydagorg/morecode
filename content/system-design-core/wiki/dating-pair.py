"""One row for two people, with the answer of each."""

from visuals import column, records, still

ROWS = [("Jonas, Maya", "yes", "yes"), ("Hugo, Maya", "no", "yes"), ("Emil, Maya", "yes", "–"), ("Karim, Rosa", "–", "yes")]


def means(first, second):
    if "–" in (first, second):
        return "waits"
    return "match" if first == second == "yes" else "no match"


notes = {i: means(*row[1:]) for i, row in enumerate(ROWS)}
assert list(notes.values()) == ["match", "no match", "waits", "waits"]
for pair, *_ in ROWS:
    assert pair.split(", ") == sorted(pair.split(", "))
still(
    "One row for each pair of people. Two yeses in a row are a match.",
    column(records(["pair", "1st says", "2nd says"], ROWS, focus="pair", done=0, notes=notes)),
)
