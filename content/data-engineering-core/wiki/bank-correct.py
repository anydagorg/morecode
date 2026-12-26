"""Friday's correction to Tuesday: new entries, and new versions of the balances beside the old ones. Account 3308's side."""

from visuals import records, step

ENTRIES = [(14, 14, 500), (15, 15, -300), (15, 15, -25), (17, 17, 1_900)]  # booked on, counts for, amount
FIX = (18, 15, 25)
NAMES = {15: "Tue 15", 16: "Wed 16", 17: "Thu 17", 18: "Fri 18"}


def balance(day, known, entries):
    return sum(n for booked, counts, n in entries if counts <= day and booked <= known)


first = [(day, day) for day in (15, 16, 17)]
second = [(day, 18) for day in (15, 16, 17)]
fixed = [*ENTRIES, FIX]
assert [balance(*v, fixed) for v in first] == [175, 175, 2_075]
assert [balance(*v, fixed) for v in second] == [200, 200, 2_100]


def table(n, **marks):
    rows = [["balance", NAMES[day], NAMES[known], f"€{balance(day, known, fixed):,}"] for day, known in first + second]
    rows.insert(3, ["entry", NAMES[FIX[1]], NAMES[FIX[0]], f"+€{FIX[2]}"])
    return records(["row", "for", "known on", "amount"], rows[:n] + [["…"] * 4] * (7 - n), **marks)


step("Friday 18 September. Tuesday to Thursday are **closed**, and their totals have been reported.", table(3))
step("Tuesday's fee of €25 was a mistake. **Write over the €175**, and the old report can't be explained.", table(3, now=0))
step("So on Friday the bank books +€25 here and −€25 on fees, **counting for Tuesday**.", table(4, now=3))
step("That night, the evenings from Tuesday on get a **second version**, €25 higher, known on Friday.", table(7, now=[4, 5, 6]))
step("The first versions **stay**. What was said on Tuesday, and what is right, can both be read.", table(7, now=[0, 4]))
