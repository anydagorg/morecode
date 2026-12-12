class Solution:
    def reverseKGroup(self, head: "ListNode | None", k: int) -> "ListNode | None":
        return reverse_groups(head, k)
