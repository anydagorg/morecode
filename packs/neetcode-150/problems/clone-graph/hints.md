## Hint 1

The graph can have cycles, so copying a node's neighbours blindly never ends. What do you need to
remember about the nodes you have already copied?

## Hint 2

Keep a dictionary from each original node to its copy. Then a node met again gives you the copy that
already exists.

## Hint 3

Visit the graph with DFS or BFS. Create the copy of a node and put it in the dictionary before you
go on to its neighbours, then append each neighbour's copy to the copy's list.
