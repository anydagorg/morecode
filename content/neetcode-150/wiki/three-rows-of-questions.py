"""A still drawing: three searches that are one, a row of no and then yes."""

from visuals import column, row, still


def ask(title, names, question, below, fits):
    answers = ["yes" if fits(x) else "no" for x in names]
    first = answers.index("yes")
    assert answers == ["no"] * first + ["yes"] * (len(names) - first)
    return column(row(answers, question, below, names=names, done=first), title=title)


turned = [6, 8, 9, 1, 3]
piles, hours = [5, 8, 3], 6
still(
    "Each has a question that is answered no up to some place, and yes from there on. Green is the "
    "first yes: the place of 5, the smallest number, and the slowest speed that is enough.",
    ask("A sorted list", [2, 4, 5, 8, 9], "at least 5?", "number", lambda x: x >= 5),
    ask("A rotated list", turned, f"at most {turned[-1]}?", "number", lambda x: x <= turned[-1]),
    ask(
        "Answers to try",
        [1, 2, 3, 4, 5],
        f"{hours} hours enough?",
        "speed",
        lambda speed: sum(-(-pile // speed) for pile in piles) <= hours,
    ),
)
