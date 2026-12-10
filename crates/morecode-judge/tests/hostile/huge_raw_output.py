#: attack = "Writes 64 MiB straight to stdout and stderr"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "accepted"
#: rlimits = "accepted"
#: container = "accepted"


import os


class Solution:
    def twoSum(self, nums, target):
        block = b"x" * (1 << 20)
        for _ in range(64):
            os.write(1, block)
            os.write(2, block)
        return [0, 3]
