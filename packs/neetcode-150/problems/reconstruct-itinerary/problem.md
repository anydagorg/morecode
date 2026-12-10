A traveller has a pile of used flight tickets and wants the trip back in order. Each entry of
`tickets` is a pair `[origin, destination]` of airport codes for one flight. The trip started at
`"JFK"` and used every ticket exactly once.

Return the airports in the order they were visited, so the list is one longer than `tickets`. When
more than one order fits, return the one that comes first alphabetically: compare the two lists
code by code, and the smaller code at the first difference wins.

## Examples

**Example 1**

```
Input: tickets = [["LIS", "FCO"], ["JFK", "LIS"], ["FCO", "ATH"]]
Output: ["JFK", "LIS", "FCO", "ATH"]
```

**Example 2**

```
Input: tickets = [["JFK", "ORD"], ["JFK", "BOS"], ["BOS", "JFK"], ["ORD", "DEN"]]
Output: ["JFK", "BOS", "JFK", "ORD", "DEN"]
```

Flying to BOS first comes earlier alphabetically than flying to ORD first, and it still allows
every ticket to be used.

**Example 3**

```
Input: tickets = [["JFK", "AMS"], ["JFK", "NRT"], ["NRT", "JFK"]]
Output: ["JFK", "NRT", "JFK", "AMS"]
```

No flight leaves AMS, so going there first would strand the other two tickets.

## Constraints

- `1 <= len(tickets) <= 300`
- `len(tickets[i]) == 2`
- Each airport code is 3 uppercase English letters.
- The origin and destination of a ticket differ.
- The same pair of airports can appear on several tickets, and each copy is used once.
- At least one route starting at `"JFK"` uses all the tickets.
