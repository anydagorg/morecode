"""The tree: each node gets the limits its ancestors set."""

from math import inf

from visuals import play, show, tree, waiting

t = tree([5, 2, 8, 1, 3, 4, 9])
limits, good, bad = {}, [], []


def valid(node, low, high):
    if len(waiting()) == 1:
        show(
            "Is this a search tree? Every node gets two limits from above, and hands tighter ones down.",
            draw(),
            at="def valid",
        )
    if not node:
        return True
    limits[node] = allowed(low, high)  # hide
    fits = low < node.val < high  # hide
    if not fits:  # hide
        bad.append(node)  # hide
        show(
            f"Enter `{node.val}`: it must be {words(low, high)}. It is smaller than its parent "
            f"{waiting()[-2].val}, as it should be, but it is on the right of {low}. The rule is broken.",
            draw(),
            at=["if not low", "return False"],
        )
    if not low < node.val < high:
        return False
    leaf = not node.left and not node.right  # hide
    if leaf:  # hide
        good.append(node)  # hide
        show(
            f"Enter `{node.val}`: it must be {words(low, high)}. It is, and nothing hangs below it.",
            draw(),
            at=["if not low", "left =", "right ="],
        )
    else:
        show(
            f"Enter `{node.val}`: it {'can be anything' if low == -inf and high == inf else 'must be ' + words(low, high) + ', and it is'}. "
            f"Everything on its left must also be below {node.val}, and on its right above.",
            draw(),
            at=["if not low", "left ="],
        )
    left = valid(node.left, low, node.val)
    right = valid(node.right, node.val, high)
    if not leaf:  # hide
        (good if left and right else bad).append(node)  # hide
        show(
            f"Both sides of `{node.val}` are fine, so it answers yes."
            if left and right
            else f"`{(node.right if left else node.left).val}` said no, so `{node.val}` has to say no too.",
            draw(),
            at="return left",
        )
    return left and right


def words(low, high):
    if low == -inf:
        return f"below {high}"
    if high == inf:
        return f"above {low}"
    return f"between {low} and {high}"


def allowed(low, high):
    if low == -inf and high == inf:
        return "any"
    if low == -inf:
        return f"< {high}"
    if high == inf:
        return f"> {low}"
    return f"{low} to {high}"


def draw():
    """The limits are written beside the nodes at work: those of finished ones would run together."""
    stack = [node for node in waiting_nodes() if node not in good and node not in bad]
    labels = {node: limit for node, limit in limits.items() if node not in good}
    return t.draw(now=stack[-1:], open=stack, done=good, bad=bad, labels=labels)


def waiting_nodes():
    """The nodes entered and not answered: the path to the one at work."""
    return [node for node in limits if node not in good]


answer = play(valid, t.root, -inf, inf)
assert answer is False
show(
    "Not a search tree: 4, in red, is on the right of 5 but smaller. Comparing every node with its "
    "parent only would have missed it, as 4 is below 8.",
    t.draw(
        open=[5, 8],
        done=good,
        bad=next(node for node in bad if node.val == 4),
        labels={node: limits[node] for node in bad},
    ),
)
