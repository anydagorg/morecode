def values(node):
    while node:
        yield node.val
        node = node.next


class Solution:
    def mergeKLists(self, lists: "list[ListNode | None]") -> "ListNode | None":
        last = head = ListNode()
        for value in merged(map(values, lists)):
            last.next = ListNode(value)
            last = last.next
        return head.next
