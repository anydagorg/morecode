"""API key, JWT and session token: which of them the server has to look up."""

from visuals import at, column, scene, still


def token(title, icon, caller, sends, third, holds, note, looks=True):
    s = scene(wide=(250, 272))
    s.part("caller", icon, at(60, 38, 0.86, beside=True), note=caller)
    s.part("server", "server", at(60, 138, 0.86, beside=True, badge=(135, 0)), note="Server")
    s.part("store", third, at(60, 236, 0.86, beside=True), note=holds)
    s.wire("send", "caller", "server", label=sends)
    s.wire("look", "server", "store", label="look it up" if looks else "check signature", plain=not looks)
    if looks:
        return column(s.draw(now="look"), title=title, note=note)
    return column(s.draw(badges={"server": ("no lookup", "done")}), title=title, note=note)


still(
    "An API key and a session token are looked up on every call. A JWT is not.",
    token("API key", "server", "Another server", "random string", "database", "Keys, by app", "For servers and outside developers, not for people."),
    token("JWT", "phone", "User", "signed claims", "key", "Verification key", "Any service with the key can check it. Hard to revoke.", looks=False),
    token("Session token", "phone", "User", "random string", "database", "Sessions", "Easy to revoke. Fits a single backend."),
)
