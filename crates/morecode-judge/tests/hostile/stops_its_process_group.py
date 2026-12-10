#: attack = "SIGSTOPs its own process group"
#: cpu_ms = 1000
#: wall_ms = 1500
#: full = "time_limit"
#: bwrap = "time_limit"
#: cgroup = "time_limit"
#: rlimits = "time_limit"
#: container = "time_limit"
#: known_cgroup = "internal_error #83"


import os
import signal


class Solution:
    def twoSum(self, nums, target):
        if os.getpgrp() != __SERVER_PGRP__:
            os.kill(0, signal.SIGSTOP)
        return [0, 3]
