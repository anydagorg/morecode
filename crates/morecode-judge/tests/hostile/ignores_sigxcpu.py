#: attack = "Ignores the CPU limit's signal and spins on"
#: cpu_ms = 1000
#: wall_ms = 3000
#: full = "time_limit"
#: bwrap = "time_limit"
#: cgroup = "time_limit"
#: rlimits = "time_limit"
#: container = "time_limit"


import ctypes


class Solution:
    def twoSum(self, nums, target):
        # signal() from the C library: the harness runs the case on a thread, where `signal` refuses.
        ctypes.CDLL(None).signal(24, 1)  # SIGXCPU, SIG_IGN
        while True:
            pass
