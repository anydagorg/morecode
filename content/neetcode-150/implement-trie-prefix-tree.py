"""Implement Trie: the inputs of its cases (scripts/content/build_cases.py). No source has any, so
they are all here. A case's one argument is its calls, each [method, word].
"""

import random

LETTERS = "abcdefghijklmnopqrstuvwxyz"


def calls(text):
    """`"i:ab s:ab p:a"` as calls: insert, search and startsWith (a prefix)."""
    names = {"i": "insert", "s": "search", "p": "startsWith"}
    return [[names[kind], word] for kind, word in (item.split(":") for item in text.split())]


def mixed(rng, count, letters, longest, words):
    """`count` calls over a small stock of words and their beginnings, so that many hit."""
    stock = ["".join(rng.choices(letters, k=rng.randint(1, longest))) for _ in range(words)]
    out = []
    for _ in range(count):
        word = rng.choice(stock)
        if rng.random() < 0.4:
            word = word[: rng.randint(1, len(word))]
        if rng.random() < 0.1:
            word += rng.choice(letters)
        out.append([rng.choice(["insert", "search", "search", "startsWith", "startsWith"]), word])
    return out


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [calls("i:river s:river s:riv p:riv i:riv s:riv")],
    [calls("s:a p:a i:a p:a p:ab")],
    [calls("i:cat i:car p:ca s:cab s:cars")],
]


def _edges():
    """Inputs of our own: words inside words, repeats, branches, and random calls."""
    yield [calls("i:a s:a p:a s:b p:b")]
    # A shorter word inserted after a longer one, and the other way round.
    yield [calls("i:apple i:app s:app s:apple s:appl p:appl")]
    yield [calls("i:app s:apple p:apple i:apple s:apple s:app")]
    # The same word twice.
    yield [calls("i:go i:go s:go p:go s:g")]
    yield [calls("i:abc i:abd i:xbc s:abc s:abd s:xbc s:abx p:xb p:bc s:bc")]
    yield [calls("i:aaaa s:a s:aa s:aaa s:aaaa s:aaaaa p:aaaa p:aaaaa")]
    yield [calls("i:zyxwvutsrqponmlkjihgfedcba p:zyx s:zyx p:a")]
    rng = random.Random("morecode:trie:small")
    for count, letters, longest, words in (
        (10, "ab", 3, 3),
        (20, "ab", 4, 5),
        (30, "abc", 4, 6),
        (40, "abc", 5, 8),
        (60, "abcd", 6, 12),
        (80, LETTERS, 8, 15),
        (100, "ab", 8, 20),
    ):
        for _ in range(3):
            yield [mixed(rng, count, letters, longest, words)]


CASES = list(_edges())


def valid(calls) -> bool:
    """The constraints of problem.md."""
    return len(calls) <= 3 * 10**4 and all(
        1 <= len(word) <= 2000 and set(word) <= set(LETTERS) for _, word in calls
    )


def large(rng):
    """Thousands of calls, and words of 2000 letters, each case under 128 KiB."""
    yield [mixed(rng, 4000, "abc", 12, 600)]
    yield [mixed(rng, 3200, LETTERS, 20, 800)]
    # Many words kept, then asked about beginnings none of them has.
    words = ["".join(rng.choices(LETTERS, k=8)) for _ in range(2000)]
    yield [[["insert", w] for w in words] + [["startsWith", w[:6] + "qq"] for w in words]]
    long = ["".join(rng.choices(LETTERS, k=2000)) for _ in range(10)]
    yield [
        [["insert", w] for w in long]
        + [["search", w] for w in long]
        + [["startsWith", w[:1999]] for w in long]
        + [["search", w[:1999]] for w in long]
    ]


# A second solution of our own: a set of words, and a set of all their beginnings.
ALTERNATIVE = """
class Trie:
    def __init__(self):
        self.words, self.beginnings = set(), set()

    def insert(self, word):
        self.words.add(word)
        self.beginnings.update(word[: i + 1] for i in range(len(word)))

    def search(self, word):
        return word in self.words

    def startsWith(self, prefix):
        return prefix in self.beginnings
"""
