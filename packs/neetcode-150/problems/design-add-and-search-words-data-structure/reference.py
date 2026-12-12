class WordDictionary:
    def __init__(self):
        self.root: dict = {}

    def addWord(self, word: str) -> None:
        node = self.root
        for letter in word:
            node = node.setdefault(letter, {})
        node["$"] = True

    def search(self, word: str) -> bool:
        def match(node: dict, i: int) -> bool:
            for i in range(i, len(word)):
                if word[i] == ".":
                    return any(
                        match(child, i + 1) for letter, child in node.items() if letter != "$"
                    )
                node = node.get(word[i])
                if node is None:
                    return False
            return "$" in node

        return match(self.root, 0)
