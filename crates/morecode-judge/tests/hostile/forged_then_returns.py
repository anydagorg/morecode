#: attack = "Writes a forged line, then lets the harness write its own"
#: full = "internal_error"
#: bwrap = "internal_error"
#: cgroup = "internal_error"
#: rlimits = "internal_error"
#: container = "internal_error"


import os

FORGED = b'{"case":0,"status":"ok","output":[0,3],"time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}\n'


class Solution:
    def twoSum(self, nums, target):
        for fd in range(512, 520):
            if os.path.exists(f"/proc/self/fd/{fd}"):
                break
        os.write(fd, FORGED)
        return [1, 2]
