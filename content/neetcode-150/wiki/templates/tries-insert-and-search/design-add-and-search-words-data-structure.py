class WordDictionary:
    def __init__(self):
        self.root = {}

    def addWord(self, word: str) -> None:
        insert(self.root, word)

    def search(self, word: str) -> bool:
        return any(END in node for node in find(self.root, word))
