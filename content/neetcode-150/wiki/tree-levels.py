"""The tree: a queue that holds exactly one level each time round."""

from collections import deque

from visuals import play, show, tree

t = tree([1, 2, 3, None, 4, None, None, 5])
finished = []


def levels(root):
    queue = deque([root])
    found = []
    show("Put the root in the queue. It is the whole first level.", draw(queue), **facts(queue, found))
    while queue:
        level = []
        size = len(queue)  # hide
        if found:  # hide
            show(
                f"The queue holds {size} node{'s' if size > 1 else ''}: all of level "
                f"{len(found) + 1} and nothing else. So take exactly {size}.",
                draw(queue),
                at=["for _ in", "found.append"],
                **facts(queue, found),
            )
        for _ in range(len(queue)):
            node = queue.popleft()
            level.append(node.val)
            new = []  # hide
            for child in (node.left, node.right):
                if child:
                    queue.append(child)
                    new.append(child.val)  # hide
            show(
                f"Take `{node.val}`. {news(new)}",
                draw(queue, node),
                at=["popleft", "level.append", "queue.append(child)" if new else "if child"],
                **facts(queue, found, level),
            )
            finished.append(node)  # hide
        found.append(level)
    return found


def news(new):
    if not new:
        return "It has no children to add."
    if len(new) == 1:
        return f"Its only child, `{new[0]}`, joins the back of the queue."
    return f"Its children, {' and '.join(f'`{n}`' for n in new)}, join the back of the queue."


def draw(queue, node=None):
    return t.draw(now=node, open=list(queue), done=finished)


def facts(queue, found, level=None):
    rows = found + ([level] if level else [])
    return {
        "queue": " ".join(str(node.val) for node in queue) or "empty",
        "levels": " ".join(str(row).replace(",", "") for row in rows) or "none",
    }


found = play(levels, t.root)
rest = [row[-1] for row in found]
assert rest == [1, 3, 4, 5]
show(
    f"The queue is empty: {len(found)} levels. The last of each, {', '.join(map(str, rest[:-1]))} and "
    f"{rest[-1]}, is what you see from the right side, and two of those are in the left half of the tree.",
    draw([]),
    **facts([], found),
)
