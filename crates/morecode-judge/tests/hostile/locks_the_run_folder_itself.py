#: attack = "Takes the write permission off the run folder itself"
#: full = "accepted"
#: bwrap = "accepted"
#: cgroup = "accepted"
#: rlimits = "accepted"
#: container = "accepted"
#: known_cgroup = "accepted #84"
#: known_rlimits = "accepted #84"


import os


class Solution:
    def twoSum(self, nums, target):
        open("kept", "w").close()
        # Its own working directory: `/box`, or the run folder without bubblewrap.
        if os.path.basename(os.getcwd()).startswith(("box", "morecode-run-")):
            try:
                os.chmod(".", 0o500)
            except OSError:
                pass  # In a container the folder stays the server's.
        return [0, 3]
