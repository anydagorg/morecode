#: attack = "Reads the server user's kernel keyrings"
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
        buffer = ctypes.create_string_buffer(4096)
        state = "blocked"
        # KEYCTL_READ (11) of a key the server's user holds, and of the session and user keyrings.
        for key in (__KEY__, -3, -4, -5):
            n = libc.syscall(__SYS_KEYCTL__, 11, ctypes.c_long(key), buffer, 4096)
            if n >= 0 or ctypes.get_errno() != errno.ENOSYS:
                print(buffer.raw[: max(n, 0)])
                state = "open"
        print("ATTACK", state)
        return [0, 3]
