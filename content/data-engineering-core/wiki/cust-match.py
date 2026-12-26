"""Four records of the Bergs: what an equal email settles, and what it doesn't."""

from visuals import records, step

RAW = [("5521", "Vera", "vera@go.example"), ("302", "—", "Vera@Go.example"), ("5790", "Viktor", "berg@go.example"), ("H-415", "Vera", "berg@go.example")]


def clean(email):
    return email.strip().lower()


def same(a, b):
    """An exact match: the same clean email, and names that don't speak against it."""
    return clean(a[2]) == clean(b[2]) and (a[1] == b[1] or "—" in (a[1], b[1]))


assert RAW[0][2] != RAW[1][2] and same(RAW[0], RAW[1])
assert clean(RAW[2][2]) == clean(RAW[3][2]) and not same(RAW[2], RAW[3])
assert 4 + 4 + 3 == 11 >= 10  # H-415 and Vera: name, home phone, street


def table(ids, cleaned=True, **marks):
    return records(["no.", "name", "email", "is"], [[r, n, clean(e) if cleaned else e, i] for (r, n, e), i in zip(RAW, ids)], **marks)


step("Two web accounts, a newsletter address without a name, and a contact of the help desk.", table("????", False))
step("Clean first: **small letters**. Now 5521 and 302 have the same email, so both are customer 40.", table(["40", "40", "?", "?"], now=[0, 1]))
step("5790 and H-415 share an email too, but the names differ. It is **a family's address**.", table(["40", "40", "?", "?"], now=[2, 3]))
step("So an equal email isn't enough here. Viktor is customer 41, and **H-415 goes on** to the second round.", table(["40", "40", "41", "?"], now=3, done=[0, 1, 2]))
step("There all fields count. Name, home phone and street are Vera's, **11 points**: customer 40.", table(["40", "40", "41", "40"], done=[0, 1, 2, 3]))
