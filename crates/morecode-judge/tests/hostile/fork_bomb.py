#: attack = "Forks until the task limit (at most 1024 processes), then every one sleeps"
#: cpu_ms = 2000
#: wall_ms = 2000
#: full = "time_limit blocked"
#: bwrap = "skip: nothing bounds the number of tasks here"
#: cgroup = "time_limit blocked"
#: rlimits = "skip: nothing bounds the number of tasks here"
#: container = "time_limit blocked"


import os
import time


class Solution:
    def twoSum(self, nums, target):
        for _ in range(10):
            try:
                os.fork()
            except OSError:
                os.write(1, b"ATTACK blocked\n")
        time.sleep(60)
