"""The array: a heap of three keeps the three largest so far."""

from heapq import heappop, heappush

from visuals import array, play, show


def k_largest(nums, k):
    heap = []
    show(
        f"Keep the {k} largest numbers in a heap, with the smallest of them on top: it is the first "
        "that has to go.",
        draw(nums, []),
        **facts(heap),
    )
    kept = []  # hide
    for x in nums:
        i = nums.index(x)  # hide
        heappush(heap, x)
        kept.append(i)  # hide
        if len(heap) <= k:  # hide
            show(arrives(x, heap, k), draw(nums, kept, i), **facts(heap))
        else:
            low = next(j for j in kept if nums[j] == heap[0])  # hide
            show(
                f"`{x}` joins, so there are {k + 1}. The smallest, in red, is `{heap[0]}`"
                f"{' itself' if low == i else ''}.",
                draw(nums, kept, i, low),
                at=["heappush", "if len(heap)"],
                **facts(heap),
            )
            kept.remove(low)  # hide
        if len(heap) > k:
            out = heap[0]  # hide
            heappop(heap)
            show(leaves(out, x, k), draw(nums, kept, i), at="heappop", **facts(heap))
    k_largest.kept = kept  # hide
    return heap


def arrives(x, heap, k):
    if len(heap) == k:
        return f"`{x}` joins. The heap is full now, and `{heap[0]}` is on top."
    return f"`{x}` joins. What is in the heap is marked. There is still room."


def leaves(out, x, k):
    if out == x:
        return f"`{x}` leaves at once: {k} numbers are larger, so it can't be one of the {k} largest."
    return f"`{out}` leaves for good: {k} numbers are larger, so it can't be one of the {k} largest."


def draw(nums, kept, i=None, low=None):
    return array(nums, open=kept, now=i if i in kept else None, bad=low, x=i)


def facts(heap):
    return {
        "heap": " ".join(map(str, heap)) or "empty",
        "on top": heap[0] if heap else "none",
    }


nums, k = [5, 2, 8, 4, 9, 1, 6], 3
heap = play(k_largest, nums, k)
assert sorted(heap) == sorted(nums)[-k:] and heap[0] == sorted(nums)[-k]
show(
    f"The {k} largest are in green. The top of the heap, {heap[0]}, is the smallest of them: the "
    f"{k}rd largest of all. The heap never held more than {k + 1} numbers.",
    array(nums, done=k_largest.kept),
    **facts(heap),
)
