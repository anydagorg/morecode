"""The array with a dictionary of lists: words with the same key end up together."""

from visuals import array, play, show


def group(words):
    groups = {}
    show(
        "Which words have the same letters? Give each word a key that is equal for exactly those.",
        array(words),
        groups="none",
    )
    for word in words:
        i = words.index(word)  # hide
        key = "".join(sorted(word))
        old = groups.get(key, [])  # hide
        say = (
            f"That key is there, so `{word}` belongs with {some(old)}, in blue."
            if old
            else "No word had that key so far."
        )  # hide
        show(
            f"Sort the letters of `{word}`: its key is `{key}`. {say}",
            array(words, now=i, open=places(words[:i], key)),
            at=["for word", "key ="],
            key=key,
            groups=len(groups),
        )
        if key not in groups:
            groups[key] = []
        groups[key].append(word)
        show(
            f"Put `{word}` {'in that group' if old else 'in a new group'}. "
            f"Green is the group of `{key}`: {some(groups[key])}.",
            array(words, done=places(words[: i + 1], key)),
            at=["groups[key].append"],
            key=key,
            groups=len(groups),
        )
    return list(groups.values())


def places(words, key):
    return [i for i, word in enumerate(words) if "".join(sorted(word)) == key]


def some(words):
    *most, last = words
    return f"{', '.join(most)} and {last}" if most else last


words = ["pot", "arm", "top", "tap", "ram", "opt"]
groups = play(group, words)
assert groups == [["pot", "top", "opt"], ["arm", "ram"], ["tap"]]
show(
    f"{len(groups)} groups: {'; '.join(some(group) for group in groups)}. No two words were ever compared: "
    "each word went straight to its group.",
    array(words, done=range(len(words))),
    groups=len(groups),
)
