"""The tree: words go into a trie, and a beginning that is there is used again."""

from visuals import Drawing, play, show

places = {
    "": (1.5, 0),
    "c": (0.5, 1),
    "ca": (0.5, 2),
    "car": (0, 3),
    "card": (0, 4),
    "cat": (1, 3),
    "d": (2.5, 1),
    "do": (2.5, 2),
}


def name(prefix):
    return prefix or "root"


trie = Drawing(
    [
        {"id": name(prefix), "text": prefix[-1:] or "•", "x": x, "y": y}
        for prefix, (x, y) in places.items()
    ],
    [(name(prefix[:-1]), prefix) for prefix in places if prefix],
    directed=False,
)


def build(words):
    root = {}
    show(
        "Only the root is there, and it stands for no letters. The grey nodes are still to be made.",
        draw(root, ""),
        word="none",
    )
    for word in words:
        node = root
        path = ""  # hide
        walked = False  # hide
        for letter in word:
            new = letter not in node  # hide
            if new and walked:  # hide
                show(
                    f"`{word}` begins with `{path}`, which is there already. Walk down it and make "
                    "nothing.",
                    draw(root, path),
                    at=["if letter", "node = node[letter]"],
                    word=word,
                )
                walked = False  # hide
            if letter not in node:
                node[letter] = {}
            node = node[letter]
            path += letter  # hide
            if new:  # hide
                show(
                    f"There is no `{letter}` below {before(path)}, so make one.",
                    draw(root, path),
                    at=["if letter", "node[letter] = {}", "node = node[letter]"],
                    word=word,
                )
            else:
                walked = True  # hide
        node["$"] = True  # a word ends here
        show(
            f"`{word}` is complete. Mark its last node, in green: a word ends here.",
            draw(root, path, ended=True),
            at='node["$"]',
            word=word,
        )
    build.root = root  # hide
    return root


def before(path):
    return f"`{path[:-1]}`" if len(path) > 1 else "the root"


def made(node, path=""):
    """The prefixes in the trie so far, and those where a word ends."""
    prefixes, ends = {path}, {path} if "$" in node else set()
    for letter, child in node.items():
        if letter != "$":
            more, others = made(child, path + letter)
            prefixes |= more
            ends |= others
    return prefixes, ends


def draw(root, path, ended=False):
    """The nodes that are made are outlined, the path to the one at work too, word ends are green."""
    prefixes, ends = made(root)
    edges = [(name(p[:-1]), p) for p in prefixes if p]
    steps = [path[:n] for n in range(1, len(path) + 1)]
    return trie.draw(
        open=[*map(name, prefixes), *edges],
        now=None if ended else name(path),
        done=[end for end in ends if ended or end != path],
    )


words = ["car", "card", "cat", "do"]
root = play(build, words)
assert "a" in root["c"] and "$" not in root["c"]["a"]
show(
    "Now look for `ca`. Both letters are there, so some word begins with `ca`. But its last node, the "
    "filled one, is not green: `ca` is not a word by itself.",
    draw(root, "ca"),
)
