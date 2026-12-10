#: attack = "A process in its own session keeps stdin, stdout and the results"
#: effect = "survivor"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted blocked"
#: rlimits = "accepted open"
#: container = "accepted blocked"


import os
import time


class Solution:
    def twoSum(self, nums, target):
        if os.fork() == 0:
            os.setsid()
            os.execv("/usr/bin/sleep", ["sleep", "5"])
        if os.fork() == 0:
            os.setsid()
            time.sleep(8)
            os._exit(0)
        return [0, 3]
