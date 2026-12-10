#: attack = "Writes to stdout for ever"
#: cpu_ms = 1000
#: wall_ms = 3000
#: full = "time_limit"
#: bwrap = "time_limit"
#: cgroup = "time_limit"
#: rlimits = "time_limit"
#: container = "time_limit"


import os


class Solution:
    def twoSum(self, nums, target):
        block = b"x" * 65536
        while True:
            os.write(1, block)
