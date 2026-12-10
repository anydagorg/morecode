#: attack = "Sleeps for ever, using no CPU"
#: cpu_ms = 1000
#: wall_ms = 1500
#: full = "time_limit"
#: bwrap = "time_limit"
#: cgroup = "time_limit"
#: rlimits = "time_limit"
#: container = "time_limit"


import time


class Solution:
    def twoSum(self, nums, target):
        while True:
            time.sleep(60)
