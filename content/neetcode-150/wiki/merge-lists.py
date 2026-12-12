"""Two linked lists joined into one: the links change, and a dummy node gives the first one a place."""

from visuals import ListNode, linked, lists, play, show

first, second = linked([1, 4]), linked([2, 3, 5, 6])
values = [1, 2, 3, 4, 5, 6]


def merge(a, b):
    dummy = tail = ListNode()
    merge.drawing = lists(  # hide
        a, dummy, b, columns=[columns(a), [0], columns(b)]
    )  # hide
    merge.dummy = dummy  # hide
    show(
        "Two sorted lists. The dummy node, with a 0, is not part of the answer. It only gives the first real node "
        "something to hang behind.",
        draw(a, b, tail),
        at=["dummy ="],
    )
    while a and b:
        small, large = (a, b) if a.val <= b.val else (b, a)  # hide
        show(
            f"Compare the two fronts. `{small.val}` is smaller than `{large.val}`, and everything behind each is larger "
            f"still. So `{small.val}` comes next.",
            draw(a, b, tail, now=small),
            at=["while a", "if a.val"],
        )
        if a.val <= b.val:
            tail.next, a = a, a.next
        else:
            tail.next, b = b, b.next
        name = "a" if small.val in (1, 4) else "b"  # hide
        before = tail  # hide
        tail = tail.next
        rest = a if name == "a" else b  # hide
        goes = f"moves on to `{rest.val}`" if rest else "is now empty"  # hide
        link = "the dummy node" if before is dummy else f"`{before.val}`"  # hide
        show(
            f"Link {link} to `{small.val}`. `{name}` {goes}, and `tail` is the last node of the answer.",
            draw(a, b, tail),
            at=["tail = tail.next"] + [f"tail.next, {name} ="],
        )
    rest = a or b  # hide
    tail.next = a or b
    show(
        f"One list is empty, so link `{tail.val}` to the front of what is left. What is behind `{rest.val}` comes along: "
        "it is linked already.",
        draw(None, None, None, done=True),
        at=["tail.next = a or b"],
    )
    return dummy.next


def columns(node):
    """Each node stands where it will be in the answer."""
    found = []
    while node:
        found.append(1 + values.index(node.val))
        node = node.next
    return found


def draw(a, b, tail, now=None, done=False):
    """What hangs behind the dummy node, up to the tail, is finished."""
    ready, node = [merge.dummy], merge.dummy
    while node is not tail and node.next:
        ready += [(node, node.next), node.next]
        node = node.next
    return merge.drawing.draw(
        now=now, done=ready, labels={merge.dummy: "dummy"}, a=a, b=b, tail=tail
    )


head = play(merge, first, second)
joined, node = [], head
while node:
    joined.append(node)
    node = node.next
assert [node.val for node in joined] == values
show(
    f"The answer starts behind the dummy node, at `{head.val}`: {', '.join(map(str, values[:-1]))} and {values[-1]}. "
    "Only links changed. No node was copied.",
    merge.drawing.draw(done=joined + list(zip(joined, joined[1:], strict=False))),
)
