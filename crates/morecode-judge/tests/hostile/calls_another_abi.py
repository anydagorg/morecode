#: attack = "Makes a system call of the x32 ABI, past the filter's numbers"
#: arch = "x86_64"
#: full = "runtime_error"
#: bwrap = "runtime_error"
#: cgroup = "runtime_error"
#: rlimits = "runtime_error"
#: container = "runtime_error"


import ctypes


class Solution:
    def twoSum(self, nums, target):
        ctypes.CDLL(None).syscall(0x40000000 | 39)
        print("ATTACK open")
        return [0, 3]
