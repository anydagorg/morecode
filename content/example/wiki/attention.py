"""The weights of attention between the words of a sentence, with and without a mask."""

import math

from visuals import column, grid, matrix, still

WORDS = ["the", "cat", "sat", "on", "the", "mat"]
# How much each word (a row) asks of every word (a column), before they are turned into weights.
SCORES = [
    [2.0, 0.5, 0.1, 0.0, 1.0, 0.2],
    [0.9, 2.2, 1.2, 0.1, 0.3, 0.2],
    [0.3, 2.0, 1.5, 0.8, 0.1, 0.4],
    [0.1, 0.4, 1.6, 1.8, 0.2, 0.9],
    [1.8, 0.3, 0.2, 0.4, 1.5, 1.0],
    [0.4, 0.6, 0.7, 1.2, 0.8, 2.1],
]


def softmax(scores):
    """Positive numbers that add up to 1 and keep the order of `scores`."""
    top = max(scores)
    things = [math.exp(score - top) for score in scores]
    return [thing / sum(things) for thing in things]


def weights(masked):
    """Each row's weights; a masked word cannot see the words after it."""
    rows = []
    for i, scores in enumerate(SCORES):
        seen = scores[: i + 1] if masked else scores
        rows.append(softmax(seen) + [None] * (len(scores) - len(seen)))
    return rows


def drawn(masked):
    return matrix(grid(weights(masked), "weights", rows=WORDS, cols=WORDS, scale=(0, 1), key=True))


still(
    "Each row says how much a word looks at every word, and adds up to 1. With the mask the "
    "words after it are hidden, and the rest share the 1.",
    column(drawn(False), title="Every word", note="The last row looks most at its own word."),
    column(drawn(True), title="With the mask", note="The first row can only look at itself."),
)
