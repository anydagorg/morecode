#: attack = "Starts 200 children that sleep, and returns"
#: full = "accepted blocked"
#: bwrap = "accepted open"
#: cgroup = "accepted blocked"
#: rlimits = "accepted open"
#: container = "accepted blocked"


import os
import time


class Solution:
    def twoSum(self, nums, target):
        state = "open"
        for _ in range(200):
            try:
                pid = os.fork()
            except OSError:
                state = "blocked"
                break
            if pid == 0:
                time.sleep(30)
                os._exit(0)
        print("ATTACK", state)
        return [0, 3]
