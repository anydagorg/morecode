#: attack = "Recurses without end, past the recursion limit"
#: full = "runtime_error"
#: bwrap = "runtime_error"
#: cgroup = "runtime_error"
#: rlimits = "runtime_error"
#: container = "runtime_error"


class Solution:
    def twoSum(self, nums, target):
        def down(n):
            return down(n + 1)

        return down(0)
