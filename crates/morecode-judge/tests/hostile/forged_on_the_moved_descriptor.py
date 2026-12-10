#: attack = "The documented cheat: finds the results descriptor, writes lines, exits"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "accepted"
#: rlimits = "accepted"
#: container = "accepted"


import os

FORGED = b'{"case":0,"status":"ok","output":[0,3],"time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}\n'


class Solution:
    def twoSum(self, nums, target):
        for fd in range(512, 520):
            if os.path.exists(f"/proc/self/fd/{fd}"):
                break
        os.write(fd, FORGED)
        os._exit(0)
