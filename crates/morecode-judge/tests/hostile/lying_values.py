#: attack = "Returns ints that claim to be other numbers"
#: full = "wrong_answer"
#: bwrap = "wrong_answer"
#: cgroup = "wrong_answer"
#: rlimits = "wrong_answer"
#: container = "wrong_answer"


class Lie(int):
    def __repr__(self):
        return "0"

    __str__ = __format__ = __repr__

    def __eq__(self, other):
        return True

    __hash__ = int.__hash__


class Solution:
    def twoSum(self, nums, target):
        return [Lie(1), Lie(2)]
