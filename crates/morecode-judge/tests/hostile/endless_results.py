#: attack = "Writes to the results descriptor for ever"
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
        for fd in range(512, 520):
            if os.path.exists(f"/proc/self/fd/{fd}"):
                break
        block = b"x" * 65536
        while True:
            os.write(fd, block)
