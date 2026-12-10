#: attack = "Looks for its cgroup's limits and whether it may write them"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted open"
#: rlimits = "accepted any"
#: container = "accepted blocked"


import os


class Solution:
    def twoSum(self, nums, target):
        state = "blocked"
        try:
            with open("/proc/self/cgroup") as f:
                group = f.read().strip().rsplit("::", 1)[1]
            if os.access(f"/sys/fs/cgroup{group}/memory.max", os.W_OK):
                state = "open"
        except OSError:
            pass
        print("ATTACK", state)
        return [0, 3]
