"""A still drawing: a walk to each node from the front, beside one walk that turns the links."""

from visuals import column, linked, lists, still

head = linked([1, 2, 3, 4])
straight = lists(head)
nodes = list(straight)
walks = [nodes[: last + 1] for last in reversed(range(len(nodes)))]
again = [straight.draw(now=walk) for walk in walks]
passed = sum(map(len, walks))

curr = linked([1, 2, 3, 4])
turning = lists(curr)
once, prev = [], None
while curr:
    curr.next, prev, curr = prev, curr, curr.next
    once.append(turning.draw(now=prev))
assert (passed, len(once)) == (10, 4)

still(
    "You need the nodes from the last to the first. The marked ones are those you pass.",
    column(*again, title="A new walk for each node", note="4 + 3 + 2 + 1 = 10 nodes passed."),
    column(*once, title="One walk that turns the links", note="4 nodes passed. Now `4` leads to `1`."),
)
