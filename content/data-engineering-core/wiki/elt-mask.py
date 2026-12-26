"""The small transformation before the load: a code for the email, and no phone number."""

from visuals import column, records, still

CODE = "k-7c1e9a"  # made with a secret key; the same email always gives the same code

still(
    "Before order 1042 is loaded, the email becomes a code and the note to the courier is dropped.",
    column(
        records(
            ["field", "in the shop", "loaded"],
            [["order", "1042", "1042"], ["email", "ana@web.example", CODE], ["note", "tel. 555-0142", "removed"], ["country", "DE", "DE"]],
            now=[1, 2], focus="loaded",
        ),
        title="Order 1042",
        note="The small t changes two fields and leaves the rest as it is.",
    ),
    column(
        records(["order", "email, loaded"], [["1042", CODE], ["1187", CODE], ["1043", "k-02bb41"]], now=[0, 1]),
        title="The code still joins",
        note="The same email gives the same code, so Ana's two orders are still counted together.",
    ),
)
