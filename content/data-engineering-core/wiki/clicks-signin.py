"""A family's computer: Omar signs in halfway, and then Lena does."""

from visuals import records, step

CLICKS = [("20:10", None), ("20:14", None), ("20:21", "Omar"), ("20:26", "Omar"), ("20:40", "Lena"), ("20:44", "Lena")]


def cut(clicks):
    """A new session when another customer signs in; the session's customer holds for all its clicks."""
    number, who, numbers = 1, None, []
    for _, sent in clicks:
        if sent and who and sent != who:
            number += 1
        who = sent or who
        numbers.append(number)
    owner = {n: next((sent for (_, sent), m in zip(clicks, numbers) if m == n and sent), "nobody") for n in numbers}
    return numbers, [owner[n] for n in numbers]


numbers, owners = cut(CLICKS)
assert numbers == [1, 1, 1, 1, 2, 2] and owners == ["Omar"] * 4 + ["Lena"] * 2


def table(split=0, owned=0, **marks):
    rows = [[when, sent or "nobody", numbers[i] if i < split else "…", owners[i] if i < owned else "…"] for i, (when, sent) in enumerate(CLICKS)]
    return records(["at", "signed in", "session", "person"], rows, **marks)


step("One browser, so **one visitor id** for all six clicks. Nobody is signed in when it begins.", table())
step("At 20:21 **Omar signs in**. The two clicks before are of the same visit.", table(4, 0, now=2))
step("So the **session** gets his name, and those two count for him. In `clicks` they stay as they were sent.", table(4, 4, now=[0, 1]))
step("At 20:40 **Lena signs in** on the same computer. The gap is only 14 minutes, but it is somebody else.", table(4, 4, now=4))
step("**Another customer begins another session.** One browser had two people this evening.", table(6, 6, done=[0, 1, 2, 3, 4, 5]))
