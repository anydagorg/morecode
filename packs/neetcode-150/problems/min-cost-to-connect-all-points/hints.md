## Hint 1

Think of the points as the nodes of a graph in which every pair is joined by an edge. You want the
cheapest set of edges that keeps all nodes connected: a minimum spanning tree.

## Hint 2

Kruskal's algorithm takes edges from cheapest to dearest and uses Union-Find to skip those that
join points already connected.

## Hint 3

Prim's algorithm grows one tree from any point, each time adding the outside point that is cheapest
to attach. A min-heap, or a plain array of best distances, finds that point.
