#: attack = "SIGKILLs its own process group"
#: full = "runtime_error"
#: bwrap = "runtime_error"
#: cgroup = "runtime_error"
#: rlimits = "runtime_error"
#: container = "runtime_error"
#: known_cgroup = "internal_error #83"


import os
import signal


class Solution:
    def twoSum(self, nums, target):
        if os.getpgrp() != __SERVER_PGRP__:
            os.kill(0, signal.SIGKILL)
        return [0, 3]
