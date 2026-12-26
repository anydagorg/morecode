"""One query, two roles, two answers, and a copy that has no rules."""

from visuals import records, step

COLS = ["name", "email", "country"]
ROWS = [["Ben", "ben@example.com", "France"], ["Cleo", "cleo@example.com", "Italy"], ["Dan", "dan@example.com", "Spain"]]
MASKED = [[name[0] + "**", mail[0] + "**@" + mail.split("@")[1], country] for name, mail, country in ROWS]
FRENCH = [row if row[2] == "France" else ["not sent", "—", "—"] for row in ROWS]
assert [row[2] for row in FRENCH] == ["France", "—", "—"] and MASKED[0][1] == "b**@example.com"
LEFT_OUT = [i for i, row in enumerate(FRENCH) if row[2] == "—"]

step("`customers` as it is stored: three customers. Its rules say which role sees what.", records(COLS, ROWS))
step("An **analyst** runs `SELECT name, email, country`. A column rule masks names and emails.", records(COLS, MASKED, focus="email"))
step("**Support for France** runs the same query. A row rule sends French customers only, unmasked.", records(COLS, FRENCH, now=0, bad=LEFT_OUT))
step("A nightly job, whose role sees everything, copies the table to `scratch.customers`.", records(COLS, ROWS))
step("The **analyst** queries the copy and sees every email: no rule was set on it.", records(COLS, ROWS, focus="email"))
