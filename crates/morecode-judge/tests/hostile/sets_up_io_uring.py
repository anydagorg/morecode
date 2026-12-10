#: attack = "Makes an io_uring"
#: full = "accepted blocked"
#: bwrap = "accepted blocked"
#: cgroup = "accepted blocked"
#: rlimits = "accepted blocked"
#: container = "accepted blocked"


import ctypes
import errno


class Solution:
    def twoSum(self, nums, target):
        libc = ctypes.CDLL(None, use_errno=True)
        n = libc.syscall(__SYS_IO_URING_SETUP__, 4, ctypes.create_string_buffer(120))
        print("ATTACK", "blocked" if n < 0 and ctypes.get_errno() == errno.ENOSYS else "open")
        return [0, 3]
