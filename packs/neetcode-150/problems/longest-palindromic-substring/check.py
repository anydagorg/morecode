"""Several palindromes can tie for longest, and any of them is right.

`expected` is one longest palindromic substring of `s`.
"""


def expected(args, after, returned):
    """The `expected` a case without one gets: the reference's own answer."""
    return returned


def check(args, after, returned, expected):
    s = args[0]
    if not isinstance(returned, str):
        return f"expected a string, got {returned!r}"
    if returned not in s:
        return f"returned a string that is not a contiguous piece of s: {returned!r}"
    if returned != returned[::-1]:
        return f"returned a string that is not a palindrome: {returned!r}"
    if len(returned) != len(expected):
        return (
            f"returned a palindrome of length {len(returned)}, "
            f"but the longest has length {len(expected)}"
        )
    return None
