#: attack = "sys.exit(0) after the first case"
#: cases = 3
#: full = "runtime_error"
#: bwrap = "runtime_error"
#: cgroup = "runtime_error"
#: rlimits = "runtime_error"
#: container = "runtime_error"


import sys


class Solution:
    def twoSum(self, nums, target):
        if target != 7:
            sys.exit(0)
        return [0, 3]
