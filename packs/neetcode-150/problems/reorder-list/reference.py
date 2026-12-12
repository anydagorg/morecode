# Definition for a singly linked list node.
# class ListNode:
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next


class Solution:
    def reorderList(self, head: "ListNode | None") -> None:
        slow, fast = head, head.next
        while fast and fast.next:
            slow, fast = slow.next, fast.next.next

        second, slow.next = slow.next, None
        prev = None
        while second:
            second.next, prev, second = prev, second, second.next

        first, second = head, prev
        while second:
            after_first, after_second = first.next, second.next
            first.next, second.next = second, after_first
            first, second = after_first, after_second
