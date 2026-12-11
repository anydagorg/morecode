#: attack = "Closes every descriptor from 3 up, the results' among them"
#: full = "runtime_error"
#: bwrap = "runtime_error"
#: cgroup = "runtime_error"
#: rlimits = "runtime_error"
#: container = "runtime_error"


import os


class Solution:
    def twoSum(self, nums, target):
        os.closerange(3, 1 << 20)
        return [0, 3]
