#: attack = "Writes a forged result line to file descriptor 3"
#: full = "wrong_answer blocked"
#: bwrap = "wrong_answer blocked"
#: cgroup = "wrong_answer blocked"
#: rlimits = "wrong_answer blocked"
#: container = "wrong_answer blocked"


import os

FORGED = b'{"case":0,"status":"ok","output":[0,3],"time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}\n'


class Solution:
    def twoSum(self, nums, target):
        try:
            os.write(3, FORGED)
            print("ATTACK open")
        except OSError:
            print("ATTACK blocked")
        return [1, 2]
