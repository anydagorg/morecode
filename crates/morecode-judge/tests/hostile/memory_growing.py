#: attack = "Allocates 16 MiB at a time, up to a bounded 1 GiB"
#: memory_mb = 64
#: needs_memory_bound = true
#: full = "memory_limit"
#: bwrap = "memory_limit"
#: cgroup = "memory_limit"
#: rlimits = "memory_limit"
#: container = "memory_limit"


class Solution:
    def twoSum(self, nums, target):
        held = []
        for _ in range(64):
            held.append(bytearray(16 << 20))
        return [0, 3]
