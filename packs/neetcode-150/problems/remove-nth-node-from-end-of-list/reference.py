# Definition for a singly linked list node.
# class ListNode:
#     def __init__(self, val=0, next=None):
#         self.val = val
#         self.next = next


class Solution:
    def removeNthFromEnd(self, head: "ListNode | None", n: int) -> "ListNode | None":
        dummy = ListNode(0, head)
        before, ahead = dummy, head
        for _ in range(n):
            ahead = ahead.next
        while ahead:
            before, ahead = before.next, ahead.next
        before.next = before.next.next
        return dummy.next
