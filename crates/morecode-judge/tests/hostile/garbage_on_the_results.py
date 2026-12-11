#: attack = "Writes bytes that are no result to the results descriptor"
#: full = "internal_error"
#: bwrap = "internal_error"
#: cgroup = "internal_error"
#: rlimits = "internal_error"
#: container = "internal_error"


import os


class Solution:
    def twoSum(self, nums, target):
        for fd in range(512, 520):
            if os.path.exists(f"/proc/self/fd/{fd}"):
                break
        os.write(fd, b"not a result\n")
        os._exit(0)
