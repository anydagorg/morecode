"""Remove Duplicates returns k and edits nums in place; both are checked.

`expected` is the list of distinct values, in order. For a case without one, `expected()` takes
them from the reference solution's call.
"""


def check(args, after, returned, expected):
    if type(returned) is not int:
        return f"expected the method to return k as an int, got {returned!r}"
    if returned != len(expected):
        return f"returned k = {returned}, expected {len(expected)}"
    nums = after[0]
    if len(nums) < returned:
        return f"nums has {len(nums)} items after the call, fewer than k = {returned}"
    for i, want in enumerate(expected):
        if nums[i] != want:
            return f"nums[{i}] is {nums[i]!r}, expected {want!r}"
    return None


def expected(args, after, returned):
    return after[0][:returned]
