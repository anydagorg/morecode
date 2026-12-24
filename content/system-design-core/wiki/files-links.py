"""One signed link, used in time, changed by hand, and used too late."""

import hashlib
import hmac

from visuals import at, column, scene, still

SECRET = b"an example, not a key"


def sign(file, until):
    """What the server adds: only someone with the secret can make it."""
    return hmac.new(SECRET, f"{file} {until}".encode(), hashlib.sha256).hexdigest()[:8]


FILE, OTHER, UNTIL = "harbour.mov", "budget.xlsx", "14:05"
signature = sign(FILE, UNTIL)


def answer(file, now):
    if not hmac.compare_digest(sign(file, UNTIL), signature):
        return "403 Forbidden"
    return "200 OK" if now <= UNTIL else "403 Forbidden"


def use(title, note, file, now, wrong=None, why=None):
    s = scene(wide=(220, 244))
    for i, (id, name) in enumerate([("file", file), ("until", UNTIL), ("sign", signature)]):
        s.part(id, "block", at(110, 34 + i * 66, size=(170, 58), badge=(0, 56)), name=name)
    said = answer(file, now)
    assert (said == "200 OK") == (wrong is None)
    return column(
        s.draw(
            filled=None if wrong else {"sign": 1},
            values={"file": "file", "until": "good until", "sign": "signature"} | ({wrong: (why, "bad")} if wrong else {}),
            badges={"sign": (said, "bad" if wrong else "done")},
        ),
        title=title, note=note,
    )


still(
    "The server signs the file and the time together. The CDN checks both itself.",
    use("Used at 14:01", "The signature fits and it is in time. It works for anyone.", FILE, "14:01"),
    use("File changed by hand", "The signature was made for another file, so it doesn't fit.", OTHER, "14:01", "file", "changed"),
    use("Used at 14:06", "The link is right but too old. The app asks our server for a new one.", FILE, "14:06", "until", "too late"),
)
