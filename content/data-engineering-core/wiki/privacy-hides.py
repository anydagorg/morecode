"""One email, hidden four ways, and what brings it back."""

import base64
import hashlib

from visuals import column, records, still

EMAIL = "mia@example.com"
HASH = hashlib.sha256(EMAIL.encode()).hexdigest()
assert HASH.startswith("99857fe1")
TOKEN = "tok-58213"  # a number handed out at random, written down beside the email
CIPHER = base64.b64encode(hashlib.sha256(b"an example, not real encryption").digest()).decode()[:8]

still(
    "`mia@example.com` as a reader without rights sees it, and what each way needs to get the email back.",
    column(
        records(
            ["way", "seen", "back by"],
            [
                ["mask", "m**@example.com", "the table"],
                ["hash", HASH[:8] + "…", "guessing"],
                ["token", TOKEN, "the vault"],
                ["encrypt", CIPHER + "…", "the key"],
            ],
        ),
        title="Mia's email",
        note="Of these, only masking keeps the email stored.",
    ),
)
