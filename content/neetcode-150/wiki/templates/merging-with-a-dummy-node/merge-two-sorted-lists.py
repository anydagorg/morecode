class Solution:
    def mergeTwoLists(
        self, list1: "ListNode | None", list2: "ListNode | None"
    ) -> "ListNode | None":
        return merge_all([list1, list2])
