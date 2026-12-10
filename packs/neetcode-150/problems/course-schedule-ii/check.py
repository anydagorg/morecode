"""Course Schedule II accepts any order that respects every prerequisite.

`expected` is one valid order, or [] when the prerequisites form a cycle.
"""


def expected(args, after, returned):
    """The `expected` a case without one gets: the reference's own answer."""
    return returned


def check(args, after, returned, expected):
    count, prerequisites = args
    if not isinstance(returned, list):
        return f"expected a list of courses, got {returned!r}"
    if not expected:
        if returned:
            return "the prerequisites form a cycle, so the answer is []"
        return None
    if not returned:
        return "returned [], but all the courses can be taken"
    if len(returned) != count:
        return f"returned {len(returned)} courses, expected all {count}"
    position = {}
    for i, course in enumerate(returned):
        if type(course) is not int or not 0 <= course < count:
            return f"{course!r} is not a course number from 0 to {count - 1}"
        if course in position:
            return f"course {course} is listed twice"
        position[course] = i
    for course, needed in prerequisites:
        if position[needed] > position[course]:
            return f"course {course} comes before its prerequisite {needed}"
    return None
