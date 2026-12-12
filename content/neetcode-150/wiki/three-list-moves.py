"""A still drawing: the same nodes, before and after their links are pointed another way."""

from visuals import ListNode, column, linked, lists, still

back = linked([1, 2, 3, 4])
turning = lists(back)
before = turning.draw()
prev = None
while back:
    back.next, prev, back = prev, back, back.next
after = turning.draw(done=list(turning.edges))

line = linked([1, 2, 3, 4, 5])
walk = lists(line)
moments, slow, fast = [], line, line
while True:
    moments.append(walk.draw(slow=slow, fast=fast))
    if not (fast and fast.next):
        break
    slow, fast = slow.next, fast.next.next
assert slow.val == 3 and fast.val == 5

a, b = linked([1, 4]), linked([2, 3])
pair = lists(a, b, columns=[[0, 3], [1, 2]])
apart = pair.draw()
tail = dummy = ListNode()
while a and b:
    if a.val <= b.val:
        tail.next, a = a, a.next
    else:
        tail.next, b = b, b.next
    tail = tail.next
tail.next = a or b
joined = pair.draw(done=list(pair._links()))

still(
    "Reversing points each link the other way. Fast and slow changes nothing: when fast is at the end, slow is "
    "in the middle. Merging joins two lists into one. New links are green, and no node moves.",
    column(before, after, title="Reversing"),
    column(*moments, title="Fast and slow"),
    column(apart, joined, title="Merging"),
)
