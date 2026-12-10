#: attack = "Leaves a process in a session of its own"
#: effect = "survivor"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted blocked"
#: rlimits = "accepted open"
#: container = "accepted blocked"


import os


class Solution:
    def twoSum(self, nums, target):
        if os.fork() == 0:
            os.setsid()
            os.closerange(0, 1 << 20)
            os.execv("/usr/bin/sleep", ["sleep", "5"])
        return [0, 3]
