"""A linked list, turned around one link at a time: the links change, the nodes stay."""

from visuals import linked, lists, play, show

head = linked([1, 2, 3, 4])
drawing = lists(head)


def reverse(head):
    prev = None
    curr = head
    show("Nothing is turned around yet.", draw(prev, curr), **ends(prev, curr))
    while curr:
        nxt = curr.next
        say = f"Keep the node after `{curr.val}` as `nxt`: the next line cuts that link."  # hide
        if not nxt:  # hide
            say = f"Nothing is after `{curr.val}`, so `nxt` is `None`."  # hide
        show(say, draw(prev, curr, nxt), **ends(prev, curr))
        curr.next = prev
        say = f"Point `{curr.val}` back at `{prev.val if prev else None}`."  # hide
        if not prev:  # hide
            say = f"Point `{curr.val}` at nothing: it will be the last node."  # hide
        now = [(curr, prev)] if prev else []  # hide
        show(say, draw(prev, curr, nxt, now), **ends(prev, curr))
        prev = curr
        curr = nxt
        to = curr.val if curr else None  # hide
        say = f"`prev` moves to `{prev.val}` and `curr` to `{to}`. Green has been turned around."  # hide
        show(say, draw(prev, curr), **ends(prev, curr))
    return prev


def draw(prev, curr, nxt=None, now=()):
    """The part already turned around is finished."""
    done = []
    node = prev
    while node:
        done.append(node)
        if node.next:
            done.append((node, node.next))
        node = node.next
    return drawing.draw(
        now=[*now, *([curr] if curr else [])], done=done, prev=prev, curr=curr, nxt=nxt
    )


def ends(prev, curr):
    return {"prev": prev.val if prev else None, "curr": curr.val if curr else None}


new = play(reverse, head)
show(
    f"`curr` ran past the end, so every link is turned. `prev` is the new head, `{new.val}`.",
    draw(new, None),
    **ends(new, None),
)
