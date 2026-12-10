"""Alien Dictionary: the inputs of its cases (scripts/content/build_cases.py)."""

import string

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [["ba", "bc", "ac", "cab"]],
    [["za", "zb", "ya"]],
    [["m", "n", "m"]],
    [["tree", "tr"]],
]

# Inputs of our own: the edges no source covers.
CASES = [
    [["q"]],
    [["abc"]],
    [["aaaa"]],
    # Repeated words are sorted; a word may be followed by a longer one that starts with it.
    [["ab", "ab", "abc"]],
    # The longer word comes first only further down the list.
    [["x", "yz", "y"]],
    # A cycle through three letters, with no pair that contradicts itself.
    [["a", "b", "c", "a"]],
    # Letters that appear only after the first difference carry no rule.
    [["az", "by", "bx"]],
    # The whole alphabet, backwards.
    [list(string.ascii_lowercase[::-1])],
]

# Not wrong: it agrees on every case once its debug print is removed. runner.py reads results from
# stdout, so the printed lines make the whole run unreadable.
# A second solution: rules from every pair of words, not only neighbours, and the largest free
# letter first.
ALTERNATIVE = """
class Solution:
    def alienOrder(self, words):
        rules = set()
        for i, first in enumerate(words):
            for second in words[i + 1 :]:
                differ = next(((a, b) for a, b in zip(first, second) if a != b), None)
                if differ:
                    rules.add(differ)
                elif len(first) > len(second):
                    return ""
        left, order = set("".join(words)), ""
        while left:
            free = [c for c in left if not any(b == c and a in left for a, b in rules)]
            if not free:
                return ""
            order += max(free)
            left.remove(max(free))
        return order
"""


def valid(words) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    letters = set(string.ascii_lowercase)
    return 1 <= len(words) <= 100 and all(
        1 <= len(w) <= 100 and set(w) <= letters for w in words
    )


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    alphabet = rng.sample(string.ascii_lowercase, 26)
    rank = {letter: i for i, letter in enumerate(alphabet)}

    def ordered(words):
        return sorted(words, key=lambda w: [rank[c] for c in w])

    def text(length):
        return "".join(rng.choice(alphabet) for _ in range(length))

    # 100 words of 100 letters that agree for a long way before they differ.
    stems = [text(90) for _ in range(5)]
    words = ordered(
        rng.choice(stems)[: rng.randint(60, 90)] + text(10) for _ in range(100)
    )
    yield [words]
    # Words that differ at once, so the rules mostly come from the first letters.
    words = ordered(text(100) for _ in range(100))
    yield [words]
    # The same list with its first word repeated at the end: no order sorts it.
    yield [words[:-1] + [words[0]]]
    # Only the very last pair breaks the order, as a word followed by its beginning.
    yield [words[:-2] + [words[-1], words[-1][:50]]]
