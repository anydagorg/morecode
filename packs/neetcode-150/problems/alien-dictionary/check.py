"""Alien Dictionary: several letter orders can be right.

`expected` is one right answer; it is "" exactly when no order sorts the words. Otherwise the
returned order is checked against the words themselves.
"""


def expected(args, after, returned):
    """The `expected` a case without one gets: the reference's own answer."""
    return returned


def check(args, after, returned, expected):
    if not isinstance(returned, str):
        return f"expected a string, got {returned!r}"
    words = args[0]
    if expected == "":
        if returned == "":
            return None
        return (
            f'no letter order sorts these words, so the answer is "", got {returned!r}'
        )
    if returned == "":
        return 'returned "", but there is a letter order that sorts these words'
    letters = set("".join(words))
    if len(returned) != len(letters) or set(returned) != letters:
        return (
            f"the answer must use each of the letters {''.join(sorted(letters))!r} exactly once, "
            f"got {returned!r}"
        )
    rank = {letter: i for i, letter in enumerate(returned)}
    keys = [[rank[letter] for letter in word] for word in words]
    for i in range(len(words) - 1):
        if keys[i] > keys[i + 1]:
            return (
                f"with the order {returned!r}, words[{i}] = {words[i]!r} would come after "
                f"words[{i + 1}] = {words[i + 1]!r}"
            )
    return None
