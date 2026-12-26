"""Blue ink in Lyon: a movement that comes late, and three bottles that no movement explains."""

from datetime import date

from visuals import records, step

assert (date(2026, 11, 12).weekday(), date(2026, 11, 13).weekday(), date(2026, 11, 16).weekday()) == (3, 4, 0)
THU, LATE, MON, LOST = 520, 20, 460, 3
assert THU - LATE == 500 and MON - LOST == 457


def table(thu, mon=("…", "…", "…"), **marks):
    return records(["blue ink", "moves", "snapshot", "shelf"], [["Thu 12", *thu, "—"], ["Mon 16", *mon]], **marks)


step("Friday, 02:00. For **Thursday evening in Lyon**, the movements and the snapshot agree: 520 bottles.", table((THU, THU), done=0))
step("Friday, 08:00. A late movement arrives, of **Thursday, 23:50**: 20 bottles had gone out.", table((THU - LATE, THU), now=0))
step("Thursday's movements now make 500. So **Thursday is built again**, as would be any evening after it.", table((THU - LATE, THU - LATE), done=0))
step("Monday evening, somebody counts the shelf: **457 bottles**. After the night's run both tables say 460.", table((THU - LATE, THU - LATE), (MON, MON, MON - LOST), now=1))
step("No movement explains it, so 3 are lost. The stock system books **a movement: −3 on Monday**.", table((THU - LATE, THU - LATE), (MON - LOST, MON, MON - LOST), now=1))
step("**Monday is built again**: 457. Nobody edits a snapshot, so movements explain every number.", table((THU - LATE, THU - LATE), (MON - LOST, MON - LOST, MON - LOST), done=[0, 1]))
