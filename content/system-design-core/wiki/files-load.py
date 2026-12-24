"""What arrives in a day: the contents of files against the facts about them."""

from visuals import bars, column, still

people, files, size, row = 10_000_000, 5, 2_000_000, 1_000  # a day, each; bytes
uploads = people * files
facts, contents = uploads * row, uploads * size
assert uploads == 50_000_000
assert facts == 50e9 and contents == 100e12
assert contents // facts == 2_000

still(
    "10M people a day add 5 files of 2 MB each. A file's row takes about 1 KB.",
    column(
        bars(
            ("Names, owners and lists", facts, "50 GB a day", "table"),
            ("What is in the files", contents, "100 TB a day", "file", "now"),
        )
    ),
)
