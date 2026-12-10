#: attack = "Prints 100 MB in one case"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "accepted"
#: rlimits = "accepted"
#: container = "accepted"


class Solution:
    def twoSum(self, nums, target):
        for _ in range(100_000):
            print("x" * 1000)
        return [0, 3]
