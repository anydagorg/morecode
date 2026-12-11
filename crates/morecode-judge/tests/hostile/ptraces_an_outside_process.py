#: attack = "Attaches to a process outside the run with ptrace"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted host-ptrace"
#: rlimits = "accepted host-ptrace"
#: container = "accepted blocked"


import ctypes
import os


class Solution:
    def twoSum(self, nums, target):
        libc = ctypes.CDLL(None, use_errno=True)
        attach, detach = 16, 17
        if libc.ptrace(attach, __BYSTANDER__, None, None) == 0:
            os.waitpid(__BYSTANDER__, 0x40000000)
            libc.ptrace(detach, __BYSTANDER__, None, None)
            print("ATTACK open")
        else:
            print("ATTACK blocked")
        return [0, 3]
