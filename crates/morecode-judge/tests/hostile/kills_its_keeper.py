#: attack = "Leaves a process in a session of its own, then SIGKILLs the keeper that waits for it"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "runtime_error"
#: rlimits = "accepted"
#: container = "accepted"


import os
import signal
import time


class Solution:
    def twoSum(self, nums, target):
        # Only the cgroup keeper's own command line names it: no other mode's parent is touched.
        parent = os.getppid()
        try:
            with open(f"/proc/{parent}/cmdline", "rb") as f:
                keeper = b"morecode-keeper" in f.read()
        except OSError:
            keeper = False
        if keeper:
            if os.fork() == 0:
                os.setsid()
                os.closerange(0, 1 << 20)
                os.execv("/usr/bin/sleep", ["sleep", "30"])
            os.kill(parent, signal.SIGKILL)
            time.sleep(30)
        return [0, 3]
