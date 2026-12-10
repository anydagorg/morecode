# Definition for a singly linked list node.
# class ListNode:
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next


class Solution:
    def reverseList(self, head: "ListNode | None") -> "ListNode | None":
        prev = None
        while head:
            head.next, prev, head = prev, head, head.next
        return prev
