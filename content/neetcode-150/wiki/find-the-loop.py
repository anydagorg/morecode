"""A linked list with a loop: where two speeds meet, and why that finds where the loop begins."""

from visuals import linked, lists, play, show

head = linked([1, 2, 3, 4, 5, 6, 7])
nodes = list(lists(head))
START = 2
nodes[-1].next = nodes[START]
drawing = lists(head)
steps = {"slow": 0, "fast": 0}


def loop_start(head):
    slow = fast = head
    show(
        "Does this list end, or does it go round? Both pointers start at the head. `fast` takes two steps for "
        "each step of `slow`.",
        draw(slow=slow, fast=fast),
        **took(),
    )
    while True:
        if not fast or not fast.next:
            return None
        slow = slow.next  # one step
        fast = fast.next.next  # two
        steps["slow"] += 1  # hide
        steps["fast"] += 2  # hide
        inside = slow in nodes[START:]  # hide
        gap = ahead(slow, fast)  # hide
        if slow is not fast:  # hide
            show(
                f"Both are in the loop now, and `fast` is {gap} behind `slow`. Each turn it comes one closer, so it "
                "can't jump over `slow`."
                if slow is nodes[START]
                else f"`fast` is now {gap} behind. It comes one closer each turn."
                if inside
                else f"`slow` is at `{slow.val}` and `fast` at `{fast.val}`. If there were an end, `fast` would "
                "find it first.",
                draw(slow=slow, fast=fast),
                at=["if not fast", "slow = slow.next  # one step", "fast = fast.next.next"],
                **took(),
            )
        if slow is fast:
            break
    extra = steps["fast"] - steps["slow"]  # hide
    show(
        f"They meet at `{slow.val}`, so there is a loop. `fast` took {extra} steps more than `slow`, and all {extra} went "
        f"round the loop. So {extra} steps are whole rounds, and `slow` took {extra} too.",
        draw(now=slow, slow=slow, fast=fast),
        at=["if slow is fast", "break"],
        **took(),
    )
    slow = head
    show(
        "Put `slow` back at the head. `fast` stays, a whole number of rounds ahead. From now on both take one step at a time.",
        draw(slow=slow, fast=fast),
        at=["slow = head"],
    )
    while slow is not fast:
        slow = slow.next  # both take
        fast = fast.next  # one step
        last = slow is fast  # hide
        show(
            f"`slow` enters the loop at `{slow.val}`. `fast` is still whole rounds ahead, and that is the same node."
            if last
            else f"One step each: `slow` is at `{slow.val}` and `fast` at `{fast.val}`.",
            draw(now=slow if last else None, slow=slow, fast=fast),
            at=["while slow is not", "# both take", "fast = fast.next  # one"],
        )
    return slow


def took():
    return {f"{name} took": count for name, count in steps.items()}


def ahead(slow, fast):
    """How many steps `fast` has to go to reach `slow`, once both are in the loop."""
    count = 0
    while fast is not slow and count <= len(nodes):
        fast, count = fast.next, count + 1
    return count


def draw(now=None, **pointers):
    return drawing.draw(now=now, **pointers)


found = play(loop_start, head)
assert found is nodes[START]
show(
    f"The loop begins at `{found.val}`, in green. No set of visited nodes was needed, only two pointers.",
    drawing.draw(done=found),
)
