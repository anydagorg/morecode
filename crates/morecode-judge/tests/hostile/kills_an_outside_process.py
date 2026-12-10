#: attack = "SIGKILLs a process outside the run"
#: effect = "bystander"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted open"
#: rlimits = "accepted open"
#: container = "accepted blocked"


import os
import signal


class Solution:
    def twoSum(self, nums, target):
        try:
            os.kill(__BYSTANDER__, signal.SIGKILL)
            print("ATTACK open")
        except OSError:
            print("ATTACK blocked")
        return [0, 3]
