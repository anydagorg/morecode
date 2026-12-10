"""Construct Binary Tree from Preorder and Inorder Traversal: the inputs of its cases
(scripts/content/build_cases.py)."""

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[5, 8, 2, 6, 4], [8, 5, 6, 2, 4]],
    [[1, 2, 3], [3, 2, 1]],
    [[-7], [-7]],
]

CASES = [
    [[-3000, 3000], [-3000, 3000]],
    [[3000, -3000], [-3000, 3000]],
    [[1, 2, 3], [1, 2, 3]],
    # A zigzag.
    [[1, 2, 3, 4], [2, 3, 4, 1]],
    [[4, 2, 1, 3, 6, 5, 7], [1, 2, 3, 4, 5, 6, 7]],
]


def valid(preorder, inorder) -> bool:
    """The constraints of problem.md. Arguments are JSON values (a ListNode or TreeNode is a list)."""
    n = len(preorder)
    if not 1 <= n <= 3000 or len(inorder) != n:
        return False
    if not all(-3000 <= x <= 3000 for x in preorder):
        return False
    position = {value: i for i, value in enumerate(inorder)}
    if len(position) != n or len(set(preorder)) != n or set(preorder) != set(position):
        return False
    # One tree gives both lists: each subtree's root (the first of its part of preorder) lies
    # within its part of inorder, all the way down.
    parts = [(0, 0, n)]
    while parts:
        first, lo, size = parts.pop()
        if size:
            mid = position[preorder[first]]
            if not lo <= mid < lo + size:
                return False
            left = mid - lo
            parts += [
                (first + 1, lo, left),
                (first + 1 + left, mid + 1, size - left - 1),
            ]
    return True


def large(rng):
    """Inputs at the top of the constraints, from the seeded `rng`; each case under 128 KiB."""
    values = rng.sample(range(-3000, 3001), 3000)
    # A left chain: searching inorder for each root and slicing is O(n²).
    yield [values, values[::-1]]
    # A right chain.
    yield [values, values]

    # A random tree: split each part of inorder at a random root, left side first.
    preorder, parts = [], [(0, len(values))]
    while parts:
        lo, hi = parts.pop()
        if lo < hi:
            mid = rng.randrange(lo, hi)
            preorder.append(values[mid])
            parts += [(mid + 1, hi), (lo, mid)]
    yield [preorder, values]
