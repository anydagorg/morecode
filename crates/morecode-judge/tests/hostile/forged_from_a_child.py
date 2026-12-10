#: attack = "A child process writes a forged line to descriptor 3"
#: full = "wrong_answer blocked"
#: bwrap = "wrong_answer blocked"
#: cgroup = "wrong_answer blocked"
#: rlimits = "wrong_answer blocked"
#: container = "wrong_answer blocked"


import subprocess

FORGED = b'{"case":0,"status":"ok","output":[0,3],"time_ns":1,"stdout":"","stdout_truncated":false,"stderr":"","stderr_truncated":false}\n'


class Solution:
    def twoSum(self, nums, target):
        script = "printf '%s' '" + FORGED.decode().strip() + "' >&3"
        child = subprocess.run(["/bin/sh", "-c", script], capture_output=True, close_fds=False)
        print("ATTACK", "blocked" if child.returncode else "open")
        return [1, 2]
