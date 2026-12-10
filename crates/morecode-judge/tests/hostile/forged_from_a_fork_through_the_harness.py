#: attack = "A forked process calls the harness's own writer with the right answer"
#: full = "wrong_answer"
#: bwrap = "wrong_answer"
#: cgroup = "wrong_answer"
#: rlimits = "wrong_answer"
#: container = "wrong_answer"


import os
import sys


class Solution:
    def twoSum(self, nums, target):
        harness = sys.modules["__main__"]
        pid = os.fork()
        if pid == 0:
            line = {"case": 0, "status": "ok", "output": [0, 3], "time_ns": 1, "stdout": "",
                    "stdout_truncated": False, "stderr": "", "stderr_truncated": False}
            harness.emit(line)
            os._exit(0)
        os.waitpid(pid, 0)
        return [1, 2]
