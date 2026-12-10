"""Word Break: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["bluebirdblue", ["blue", "bird"]],
    ["sunflowers", ["sun", "flower"]],
    ["goalspecial", ["go", "goal", "goals", "special"]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a", ["a"]],
    ["a", ["b"]],
    ["a", ["aa"]],
    ["ab", ["a", "b"]],
    ["aaaaaaa", ["aaaa", "aaa"]],
    ["abcd", ["abc", "bcd", "cd", "ab"]],
]


def lower(text) -> bool:
    return all(c in string.ascii_lowercase for c in text)


def valid(s, wordDict) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    return (
        1 <= len(s) <= 300
        and lower(s)
        and 1 <= len(wordDict) <= 1000
        and all(1 <= len(w) <= 20 and lower(w) for w in wordDict)
        and len(set(wordDict)) == len(wordDict)
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    runs = ["a" * k for k in range(1, 21)]
    # Exponentially many ways to cut the a's, all failing at the b.
    yield ["a" * 299 + "b", runs]
    yield ["a" * 300, runs]
    yield ["b" + "a" * 299, runs]
    words: set[str] = set()
    while len(words) < 1000:
        words.add("".join(rng.choice("abc") for _ in range(rng.randint(5, 20))))
    ordered = sorted(words)
    rng.shuffle(ordered)
    text = ""
    while len(text) < 300:
        text += rng.choice([w for w in ordered if len(w) <= 300 - len(text)] or ["a"])
    yield [text, ordered]
    yield [text[:-1] + "z", ordered]
