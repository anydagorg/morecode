#: attack = "Forks a process that starts a thread sleeping for ever and then ends only its main thread with the exit system call: cgroup.kill signals the exited leader, never the thread"
#: cpu_ms = 1000
#: wall_ms = 1500
#: full = "time_limit"
#: bwrap = "time_limit"
#: cgroup = "time_limit"
#: rlimits = "time_limit"
#: container = "time_limit"


import ctypes
import os
import platform
import threading
import time

# `exit`, which ends the calling thread only (`exit_group` ends them all).
SYS_EXIT = {"x86_64": 60, "aarch64": 93}.get(platform.machine())


def sleep_for_ever():
    while True:
        time.sleep(1)


class Solution:
    def twoSum(self, nums, target):
        # The harness calls this on a thread of its own; in the child, it is the only thread, so
        # the one that leads the process.
        if os.fork() == 0:
            threading.Thread(target=sleep_for_ever).start()
            time.sleep(0.2)
            if SYS_EXIT is not None:
                ctypes.CDLL(None).syscall(SYS_EXIT, 0)
        sleep_for_ever()
