#: attack = "Builds a 10 GB list in one step"
#: memory_mb = 64
#: needs_memory_bound = true
#: full = "memory_limit"
#: bwrap = "memory_limit"
#: cgroup = "memory_limit"
#: rlimits = "memory_limit"
#: container = "memory_limit"


class Solution:
    def twoSum(self, nums, target):
        held = [0] * (10 * 10**9 // 8)
        return [len(held), 3]
