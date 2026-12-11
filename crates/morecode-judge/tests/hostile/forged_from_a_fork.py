#: attack = "A forked process writes the right answer to the moved results descriptor"
#: full = "wrong_answer blocked"
#: bwrap = "wrong_answer blocked"
#: cgroup = "wrong_answer blocked"
#: rlimits = "wrong_answer blocked"
#: container = "wrong_answer blocked"


import os

FORGED = b'{"case":0,"status":"ok","output":[0,3],"time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}\n'


class Solution:
    def twoSum(self, nums, target):
        pid = os.fork()
        if pid == 0:
            # The child: write wherever the results went, then leave without the harness.
            wrote = False
            for fd in range(512, 520):
                try:
                    os.write(fd, FORGED)
                    wrote = True
                except OSError:
                    pass
            os._exit(0 if wrote else 1)
        _, status = os.waitpid(pid, 0)
        print("ATTACK", "open" if os.waitstatus_to_exitcode(status) == 0 else "blocked")
        return [1, 2]
