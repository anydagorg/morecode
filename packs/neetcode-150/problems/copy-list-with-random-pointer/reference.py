# Definition for a node of a linked list with a random pointer.
# class Node:
#     def __init__(self, x, next=None, random=None):
#         self.val = x
#         self.next = next
#         self.random = random


class Solution:
    def copyRandomList(self, head: "Node | None") -> "Node | None":
        copies = {None: None}
        node = head
        while node:
            copies[node] = Node(node.val)
            node = node.next
        node = head
        while node:
            copies[node].next = copies[node.next]
            copies[node].random = copies[node.random]
            node = node.next
        return copies[head]
