class Trie:
    def __init__(self):
        self.root = {}

    def insert(self, word: str) -> None:
        insert(self.root, word)

    def search(self, word: str) -> bool:
        return any(END in node for node in find(self.root, word))

    def startsWith(self, prefix: str) -> bool:
        return bool(find(self.root, prefix))
