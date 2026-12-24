"""One follow, kept in two orders, as two questions are asked of it."""

from visuals import column, records, still

FOLLOWS = [("Ivy", "Lena"), ("Ivy", "Owl Cam"), ("Noor", "Lena"), ("Noor", "Marco"), ("Noor", "Owl Cam"), ("Sam", "Lena")]
by_reader = sorted(FOLLOWS)
by_account = sorted((account, reader) for reader, account in FOLLOWS)
noor = [i for i, (reader, _) in enumerate(by_reader) if reader == "Noor"]
lena = [i for i, (account, _) in enumerate(by_account) if account == "Lena"]
assert noor == [2, 3, 4] and lena == [0, 1, 2]

still(
    "The same follows, sorted in two ways, so each answer is one run of rows.",
    column(
        records(["reader", "account"], by_reader, focus="reader", now=noor),
        title="Whom does Noor follow?", note="Sorted by reader. Asked when a feed is built from nothing.",
    ),
    column(
        records(["account", "reader"], by_account, focus="account", now=lena),
        title="Who follows Lena?", note="Sorted by account. Asked each time Lena publishes a post.",
    ),
)
