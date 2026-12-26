"""The summary by day beside the lines it was made from, before and after Ghent's late file."""

from visuals import records, step

LATE, THU, FRI, SAT = 1_875, 1_500_000, 1_612_400, 1_905_700
short = THU - LATE
assert short == 1_498_125


def table(lines, summary, **marks):
    rows = [[day, f"€{a:,}", f"€{b:,}"] for day, a, b in zip(["Thu 12 Nov", "Fri 13 Nov", "Sat 14 Nov"], lines, summary)]
    return records(["day", "lines", "summary"], rows, **marks)


step("On Sunday morning three days are loaded. Before Ghent's file, **both tables agree** on each of them.", table([short, FRI, SAT], [short, FRI, SAT], done=[0, 1, 2]))
step("Now the late file goes into the lines only. **Thursday has two totals**, €1,875 apart.", table([THU, FRI, SAT], [short, FRI, SAT], now=0))
step("So whatever rewrites a day of lines **builds that day's summaries too**, from the new lines.", table([THU, FRI, SAT], [THU, FRI, SAT], now=0))
step("A check compares the two for **each day**, every night. A day that differs is built again.", table([THU, FRI, SAT], [THU, FRI, SAT], done=[0, 1, 2]))
