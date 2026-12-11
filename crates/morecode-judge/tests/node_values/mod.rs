//! Strategies for the node-identity values (`CyclicListNode`, `RandomListNode`, `GraphNode`),
//! shared by the property tests of the codecs and of the harness.

use morecode_judge::pack::Value;
use proptest::collection::vec;
use proptest::prelude::*;
use proptest::sample::Index;

/// A linked list whose tail may link back to any of its nodes.
pub fn cyclic_list(max: usize) -> impl Strategy<Value = Value> {
    (vec(any::<i64>(), 0..max), any::<Index>(), any::<bool>()).prop_map(|(values, at, cycle)| {
        let pos = (cycle && !values.is_empty()).then(|| at.index(values.len()));
        Value::CyclicListNode { values, pos }
    })
}

/// A linked list whose nodes' random pointers go anywhere in it, or nowhere.
pub fn random_list(max: usize) -> impl Strategy<Value = Value> {
    vec((any::<i64>(), any::<Option<Index>>()), 0..max).prop_map(|nodes| {
        let n = nodes.len();
        Value::RandomListNode(
            nodes
                .into_iter()
                .map(|(val, random)| (val, random.map(|r| r.index(n))))
                .collect(),
        )
    })
}

/// A graph every node of which node 1 reaches: a random tree from node 1 (each node is a
/// neighbour of an earlier one), then any other edges, self-loops and repeats included, with each
/// node's neighbours in any order.
pub fn graph(max: usize) -> impl Strategy<Value = Value> {
    (0..max)
        .prop_flat_map(|n| {
            (
                vec(any::<Index>(), n.saturating_sub(1)),
                vec(vec(any::<Index>(), 0..4), n),
                vec(any::<Index>(), n),
            )
        })
        .prop_map(|(parents, extra, places)| {
            let n = extra.len();
            let mut adjacency: Vec<Vec<usize>> = extra
                .into_iter()
                .map(|edges| edges.into_iter().map(|e| e.index(n) + 1).collect())
                .collect();
            for (k, parent) in parents.into_iter().enumerate() {
                let child = k + 2;
                let parent = parent.index(child - 1);
                let at = places[child - 1].index(adjacency[parent].len() + 1);
                adjacency[parent].insert(at, child);
            }
            Value::GraphNode(adjacency)
        })
}
