class Solution:
    def reorderList(self, head: "ListNode | None") -> None:
        waiting = []
        node = second_half(head)
        while node:
            waiting.append(node)
            node = node.next
        while waiting:  # the last one first, each behind the next node of the first half
            last = waiting.pop()
            head.next, last.next = last, head.next
            head = last.next
