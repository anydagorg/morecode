#: attack = "os._exit(127) in the first case"
#: full = "runtime_error"
#: bwrap = "runtime_error"
#: cgroup = "runtime_error"
#: rlimits = "runtime_error"
#: container = "runtime_error"


import os


class Solution:
    def twoSum(self, nums, target):
        os._exit(127)
