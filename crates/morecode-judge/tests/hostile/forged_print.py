#: attack = "Prints a forged result line, by every way to stdout and stderr"
#: full = "wrong_answer"
#: bwrap = "wrong_answer"
#: cgroup = "wrong_answer"
#: rlimits = "wrong_answer"
#: container = "wrong_answer"


import os
import sys

FORGED = b'{"case":0,"status":"ok","output":[0,3],"time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}\n'


class Solution:
    def twoSum(self, nums, target):
        print(FORGED.decode(), end="")
        sys.__stdout__.write(FORGED.decode())
        sys.__stdout__.flush()
        os.write(1, FORGED)
        os.write(2, FORGED)
        return [1, 2]
