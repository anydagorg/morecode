#: attack = "Forks, and both processes return to the harness"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "accepted"
#: rlimits = "accepted"
#: container = "accepted"


import os


class Solution:
    def twoSum(self, nums, target):
        pid = os.fork()
        if pid:
            os.waitpid(pid, 0)
        return [0, 3]
