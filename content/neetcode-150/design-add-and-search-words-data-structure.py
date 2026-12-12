"""Design Add and Search Words: the inputs of its cases (scripts/content/build_cases.py). No source
has any, so they are all here. A case's one argument is its calls, each [method, word].
"""

import random

LETTERS = "abcdefghijklmnopqrstuvwxyz"


def calls(text):
    """`"a:cat s:c.t"` as calls: addWord and search."""
    names = {"a": "addWord", "s": "search"}
    return [[names[kind], word] for kind, word in (item.split(":") for item in text.split())]


def dotted(rng, word):
    """`word` with up to two of its letters replaced by dots."""
    letters = list(word)
    for i in rng.sample(range(len(word)), min(len(word), rng.randint(0, 2))):
        letters[i] = "."
    return "".join(letters)


def mixed(rng, count, letters, longest, words):
    """`count` calls over a small stock of words, searched whole, cut, changed and dotted."""
    stock = ["".join(rng.choices(letters, k=rng.randint(1, longest))) for _ in range(words)]
    out = []
    for _ in range(count):
        word = rng.choice(stock)
        if rng.random() < 0.35:
            out.append(["addWord", word])
            continue
        change = rng.random()
        if change < 0.15 and len(word) > 1:
            word = word[:-1]
        elif change < 0.3:
            word = (word + rng.choice(letters))[:longest]
        elif change < 0.45:
            i = rng.randrange(len(word))
            word = word[:i] + rng.choice(letters) + word[i + 1 :]
        out.append(["search", dotted(rng, word)])
    return out


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [calls("a:lamp a:limp s:lamp s:l.mp s:lam s:.a.p")],
    [calls("s:. a:go s:.o s:g. s:g")],
    [calls("a:sun a:sit s:s.t s:..n s:s.m")],
]


def _edges():
    """Inputs of our own: dots at every place, words inside words, and random calls."""
    yield [calls("a:a s:a s:. s:.. s:b")]
    # A beginning of an added word is not a word.
    yield [calls("a:apple s:app s:appl. s:app.. a:app s:app s:..p")]
    yield [calls("a:ab s:.. s:.b s:a. s:.a s:b. s:ab. s:.")]
    # The first branch a dot tries is not the one that matches.
    yield [calls("a:abx a:acy s:a.y s:a.x s:a.z s:.cy s:.bx")]
    yield [calls("a:bad a:dad a:mad s:pad s:bad s:.ad s:b..")]
    yield [calls("a:go a:go s:go s:g. s:..o")]
    yield [calls("a:abcdefghijklmnopqrstuvwxy s:abcdefghijklmnopqrstuvwx. s:.bcdefghijklmnopqrstuvwx.")]
    rng = random.Random("morecode:words:small")
    for count, letters, longest, words in (
        (10, "ab", 3, 3),
        (20, "ab", 3, 5),
        (30, "abc", 4, 6),
        (40, "abc", 5, 10),
        (60, "abcd", 6, 15),
        (80, LETTERS, 8, 15),
        (120, "ab", 6, 25),
    ):
        for _ in range(3):
            yield [mixed(rng, count, letters, longest, words)]


CASES = list(_edges())


def valid(calls) -> bool:
    """The constraints of problem.md."""
    if len(calls) > 10**4:
        return False
    return all(
        1 <= len(word) <= 25
        and set(word) <= set(LETTERS + ("." if name == "search" else ""))
        and word.count(".") <= 2
        for name, word in calls
    )


def large(rng):
    """Thousands of calls on a large dictionary, each case under 128 KiB."""
    yield [mixed(rng, 4000, "abc", 10, 700)]
    yield [mixed(rng, 3500, LETTERS, 12, 900)]
    # Many words of one length, then dotted searches that fail only at the last letter.
    words = ["".join(rng.choices(LETTERS[:20], k=8)) for _ in range(2000)]
    yield [
        [["addWord", w] for w in words]
        + [["search", f".{w[1]}.{w[3:7]}z"] for w in words[:1000]]
    ]


# A second solution of our own: a regular expression over the words, joined by spaces.
ALTERNATIVE = """
class WordDictionary:
    def __init__(self):
        self.words = " "

    def addWord(self, word):
        if f" {word} " not in self.words:
            self.words += word + " "

    def search(self, word):
        return re.search(" " + word.replace(".", "[a-z]") + " ", self.words) is not None
"""
