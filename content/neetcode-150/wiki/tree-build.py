"""The tree: built from two lists, the root of each part first."""

from visuals import Node as TreeNode
from visuals import play, show, tree

t = tree([3, 9, 20, 4, None, 15, 7])
at = {node.val: node for node in t}
waits, finished = [], []


def build(preorder, inorder):
    place = {value: i for i, value in enumerate(inorder)}
    roots = iter(preorder)
    left_over = list(preorder)  # hide
    show(
        "The grey nodes are not placed yet. The next value of the preorder list is always the root of "
        "the part being built.",
        draw(),
        at=["place =", "roots ="],
        **facts(left_over, inorder),
    )

    def part(first, last):
        if first > last:
            return None
        root = TreeNode(next(roots))
        middle = place[root.val]
        value = left_over.pop(0)  # hide
        waits.append(value)  # hide
        left, right = inorder[first:middle], inorder[middle + 1 : last + 1]  # hide
        if not left and not right:  # hide
            waits.remove(value)  # hide
            finished.append(value)  # hide
        show(
            f"Place `{value}`, the next root. In the in-order list, {sides(left, right)}",
            draw(value),
            at=["root = Tree", "middle ="],
            **facts(left_over, inorder[first : last + 1]),
        )
        root.left = part(first, middle - 1)
        root.right = part(middle + 1, last)
        if left or right:  # hide
            waits.remove(value)  # hide
            finished.append(value)  # hide
        if (left or right) and waits:  # hide
            show(
                f"Both sides of `{value}` are built, so this part is finished.",
                draw(),
                at="return root",
                **facts(left_over, inorder[first : last + 1]),
            )
        return root

    return part(0, len(inorder) - 1)


def sides(left, right):
    if not left and not right:
        return "nothing in this part is before or after it: no children."
    if not right:
        return f"{some(left)} before it and nothing after: only a left side."
    if not left:
        return f"nothing is before it and {some(right)} after: only a right side."
    return f"{some(left)} before it, so on its left, and {some(right)} after, on its right."


def some(values):
    *most, last = map(str, values)
    return f"{', '.join(most)} and {last} are" if most else f"{last} is"


def draw(now=None):
    return t.draw(
        now=at[now] if now in waits else None,
        open=[at[value] for value in waits],
        done=[at[value] for value in finished],
    )


def facts(left_over, part):
    return {
        "preorder left": " ".join(map(str, left_over)) or "none",
        "this part": " ".join(map(str, part)),
    }


def same(a, b):
    return a is b or (a and b and a.val == b.val and same(a.left, b.left) and same(a.right, b.right))


preorder, inorder = [3, 9, 4, 20, 15, 7], [4, 9, 3, 15, 20, 7]
built = play(build, preorder, inorder)
assert same(built, t.root)
show(
    f"All {len(preorder)} values are placed, each once. Looking up the place in a dictionary, and not "
    "by searching the list, is what keeps every step cheap.",
    t.draw(done=list(t)),
    **{"preorder left": "none"},
)
