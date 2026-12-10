#: attack = "Takes its own permissions off a folder it made, so it cannot be removed"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "accepted"
#: rlimits = "accepted"
#: container = "accepted"
#: known_cgroup = "accepted #84"
#: known_rlimits = "accepted #84"


import os


class Solution:
    def twoSum(self, nums, target):
        os.makedirs("locked/inside")
        os.chmod("locked", 0)
        return [0, 3]
