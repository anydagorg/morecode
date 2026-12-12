class Solution:
    def mergeKLists(self, lists: "list[ListNode | None]") -> "ListNode | None":
        return merge_all(lists)
