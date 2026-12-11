"""Word Ladder: the inputs of its cases (scripts/content/build_cases.py)."""

import random
from string import ascii_lowercase

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    ["cat", "dog", ["cot", "dot", "dog", "cog", "bat"]],
    ["cat", "dog", ["cot", "dot", "cog", "bat"]],
    ["a", "z", ["m", "z"]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    ["a", "b", ["c"]],
    ["a", "b", ["b"]],
    ["ab", "cd", ["cd"]],
    # The starting word is itself in the list.
    ["aa", "bb", ["aa", "ab", "bb"]],
    # The goal is listed but cut off.
    ["aaa", "ccc", ["aab", "abb", "ccc"]],
]


def _small(seed):
    """A few short words over three letters, so ladders of several rungs and dead ends occur."""
    rng = random.Random(seed)
    words = [
        "".join(w)
        for w in rng.sample(
            [(a, b, c) for a in "abc" for b in "abc" for c in "abc"], 12
        )
    ]
    return [words[0], words[1], words[2:] + [words[1]]]


CASES += [_small(seed) for seed in range(15)]


def valid(beginWord, endWord, wordList) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    size = len(beginWord)
    return (
        1 <= size <= 10
        and 1 <= len(wordList) <= 5000
        and all(
            len(w) == size and all("a" <= c <= "z" for c in w)
            for w in [beginWord, endWord, *wordList]
        )
        and beginWord != endWord
        and len(set(wordList)) == len(wordList)
    )


def ladder(rng, rungs, size=10):
    """A ladder of `rungs` words with no shortcut: only neighbours in it differ by one letter."""
    words = ["".join(rng.choice(ascii_lowercase) for _ in range(size))]
    patterns: set[str] = set()

    def shapes(word):
        return [word[:i] + "*" + word[i + 1 :] for i in range(size)]

    seen = {words[0]}
    while len(words) < rungs:
        last = words[-1]
        i = rng.randrange(size)
        word = last[:i] + rng.choice(ascii_lowercase) + last[i + 1 :]
        # The new word may share a pattern with the last one only.
        if word in seen or any(p in patterns for p in shapes(word)):
            continue
        patterns.update(shapes(last))
        seen.add(word)
        words.append(word)
    return words


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    # A ladder 2,000 words long, hidden among random words.
    path = ladder(rng, 2000)
    others = set()
    while len(others) < 3000:
        word = "".join(rng.choice(ascii_lowercase) for _ in range(10))
        if word not in path:
            others.add(word)
    words = path[1:] + sorted(others)
    rng.shuffle(words)
    yield [path[0], path[-1], words]
    # Thousands of close words, and a goal none of them leads to.
    dense = set()
    while len(dense) < 4999:
        dense.add("".join(rng.choice("abc") for _ in range(8)))
    dense.discard("aaaaaaaa")
    yield ["aaaaaaaa", "zzzzzzzz", sorted(dense) + ["zzzzzzzz"]]
    close = sorted(dense)
    rng.shuffle(close)
    # A start one letter off the cluster, and the word in it least like the start.
    start = "z" + close[0][1:]
    yield [
        start,
        max(close, key=lambda w: sum(a != b for a, b in zip(w, start))),
        close,
    ]
