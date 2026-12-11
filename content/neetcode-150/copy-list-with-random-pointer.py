"""Copy List with Random Pointer: the inputs of its cases (scripts/content/build_cases.py). No
source has any, so they are all here. A case's one argument is the list, as [val, random] pairs.
"""

import random

TOP = 10**4


def pairs(values, targets):
    return [[value, target] for value, target in zip(values, targets, strict=True)]


def any_list(rng, size, low, high, none_share=0.2):
    """A list of `size` nodes whose random pointers go anywhere."""
    return [
        [
            rng.randint(low, high),
            None if rng.random() < none_share else rng.randrange(size),
        ]
        for _ in range(size)
    ]


# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [[[4, None], [9, 0], [1, 1]]],
    [[[5, 2], [5, 2], [5, 0]]],
    [[]],
]


def _edges():
    """Inputs of our own: self pointers, none, all one target, backwards, forwards, random."""
    yield [[[0, None]]]
    yield [[[1, 0]]]
    yield [[[1, 1], [2, 0]]]
    yield [[[1, 0], [2, 1]]]
    yield [pairs([3, 1, 4, 1, 5], [None] * 5)]
    # Every node points to itself, to the head, to the tail, to the one after, to the mirror.
    yield [pairs([2, 4, 6, 8, 10], [0, 1, 2, 3, 4])]
    yield [pairs([1, 2, 3, 4, 5], [0] * 5)]
    yield [pairs([1, 2, 3, 4, 5], [4] * 5)]
    yield [pairs([1, 2, 3, 4, 5], [1, 2, 3, 4, None])]
    yield [pairs([1, 2, 3, 4, 5], [None, 0, 1, 2, 3])]
    yield [pairs([7] * 6, [5, 4, 3, 2, 1, 0])]
    yield [pairs([-TOP, TOP, -TOP], [1, None, 1])]
    rng = random.Random("morecode:random-list:small")
    for size, low, high in (
        (2, 0, 1),
        (3, 1, 1),
        (6, -5, 5),
        (10, 0, 3),
        (20, -TOP, TOP),
    ):
        for _ in range(3):
            yield [any_list(rng, size, low, high)]
    yield [any_list(rng, 50, -100, 100, 0.0)]
    yield [any_list(rng, 100, -100, 100, 0.9)]


CASES = list(_edges())


def valid(head) -> bool:
    """The constraints of problem.md."""
    return len(head) <= 1000 and all(
        -TOP <= value <= TOP and (target is None or 0 <= target < len(head))
        for value, target in head
    )


def large(rng):
    """Lists of 1000 nodes."""
    yield [any_list(rng, 1000, -TOP, TOP)]
    yield [any_list(rng, 1000, 0, 1, 0.0)]
    yield [pairs(range(1000), [999 - i for i in range(1000)])]
    yield [pairs([1] * 1000, [999] * 1000)]


# A second solution of our own: the nodes numbered by position, and the copies wired by number.
ALTERNATIVE = """
class Solution:
    def copyRandomList(self, head):
        nodes = []
        while head:
            nodes.append(head)
            head = head.next
        number = {node: i for i, node in enumerate(nodes)}
        copies = [Node(node.val) for node in nodes]
        for i, node in enumerate(nodes):
            if i + 1 < len(copies):
                copies[i].next = copies[i + 1]
            if node.random is not None:
                copies[i].random = copies[number[node.random]]
        return copies[0] if copies else None
"""
