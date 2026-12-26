"""Sales and help desk tickets by country, in one report."""

from visuals import column, records, still

SALES = {"Germany": 50, "France": 8}  # revenue in euro
TICKETS = {"Germany": 2, "Italy": 1}
countries = ["Germany", "France", "Italy"]
rows = [[name, f"€{SALES.get(name, 0)}", TICKETS.get(name, 0)] for name in countries]
assert rows == [["Germany", "€50", 2], ["France", "€8", 0], ["Italy", "€0", 1]]

still(
    "Revenue and help desk tickets by country, side by side: both reports use one customer table.",
    column(records(["country", "revenue", "tickets"], rows, focus="country"), note="A few rows of Quillby's data, not all of it."),
)
