/*
 * Completion in the code editor: names in scope, Python's keywords and builtins, the judge's
 * prelude, the standard modules it imports and the class's own attributes and methods after `self.`.
 * `ui/scripts/completions.test.mjs` holds the lists to the bundled Python.
 */
import {
  acceptCompletion,
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionSource,
  closeCompletion,
  moveCompletionSelection,
  selectedCompletion,
  startCompletion,
} from "@codemirror/autocomplete";
import { globalCompletion, localCompletionSource } from "@codemirror/lang-python";
import { syntaxTree } from "@codemirror/language";
import { type Extension, Prec } from "@codemirror/state";
import { type Command, keymap } from "@codemirror/view";
import type { SyntaxNode } from "@lezer/common";
import type { Schemas } from "../../api/client";

/** The names `PRELUDE` in `crates/morecode-judge/src/harness/harness.py` defines. */
export const PRELUDE_NAMES: readonly string[] = [
  "AbstractSet",
  "Annotated",
  "Any",
  "AnyStr",
  "AsyncContextManager",
  "AsyncGenerator",
  "AsyncIterable",
  "AsyncIterator",
  "Awaitable",
  "BinaryIO",
  "ByteString",
  "Callable",
  "ChainMap",
  "ClassVar",
  "Collection",
  "Concatenate",
  "Container",
  "ContextManager",
  "Coroutine",
  "Counter",
  "DefaultDict",
  "Deque",
  "Dict",
  "Final",
  "ForwardRef",
  "FrozenSet",
  "Generator",
  "Generic",
  "Hashable",
  "IO",
  "ItemsView",
  "Iterable",
  "Iterator",
  "KeysView",
  "List",
  "Literal",
  "LiteralString",
  "Mapping",
  "MappingView",
  "Match",
  "MutableMapping",
  "MutableSequence",
  "MutableSet",
  "NamedTuple",
  "Never",
  "NewType",
  "NoReturn",
  "NotRequired",
  "Optional",
  "OrderedDict",
  "ParamSpec",
  "ParamSpecArgs",
  "ParamSpecKwargs",
  "Pattern",
  "Protocol",
  "Required",
  "Reversible",
  "Self",
  "Sequence",
  "Set",
  "Sized",
  "SupportsAbs",
  "SupportsBytes",
  "SupportsComplex",
  "SupportsFloat",
  "SupportsIndex",
  "SupportsInt",
  "SupportsRound",
  "TYPE_CHECKING",
  "Text",
  "TextIO",
  "Tuple",
  "Type",
  "TypeAlias",
  "TypeAliasType",
  "TypeGuard",
  "TypeVar",
  "TypeVarTuple",
  "TypedDict",
  "Union",
  "Unpack",
  "ValuesView",
  "accumulate",
  "assert_never",
  "assert_type",
  "bisect",
  "bisect_left",
  "bisect_right",
  "cache",
  "cast",
  "ceil",
  "clear_overloads",
  "cmp_to_key",
  "collections",
  "combinations",
  "dataclass_transform",
  "defaultdict",
  "deque",
  "final",
  "floor",
  "functools",
  "gcd",
  "get_args",
  "get_origin",
  "get_overloads",
  "get_type_hints",
  "heapify",
  "heappop",
  "heappush",
  "heappushpop",
  "heapq",
  "heapreplace",
  "inf",
  "insort",
  "is_typeddict",
  "isqrt",
  "itertools",
  "lru_cache",
  "math",
  "nlargest",
  "no_type_check",
  "no_type_check_decorator",
  "nsmallest",
  "operator",
  "overload",
  "override",
  "permutations",
  "product",
  "random",
  "re",
  "reduce",
  "reveal_type",
  "runtime_checkable",
  "sqrt",
  "string",
];

/** Python's keywords, `keyword.kwlist` on the bundled Python. */
export const PYTHON_KEYWORDS: readonly string[] = [
  "False",
  "None",
  "True",
  "and",
  "as",
  "assert",
  "async",
  "await",
  "break",
  "class",
  "continue",
  "def",
  "del",
  "elif",
  "else",
  "except",
  "finally",
  "for",
  "from",
  "global",
  "if",
  "import",
  "in",
  "is",
  "lambda",
  "nonlocal",
  "not",
  "or",
  "pass",
  "raise",
  "return",
  "try",
  "while",
  "with",
  "yield",
];

/** What each module the prelude imports makes public: its `__all__`, else its public names. */
export const STANDARD_MODULE_MEMBERS: Readonly<Record<string, readonly string[]>> = {
  bisect: ["bisect", "bisect_left", "bisect_right", "insort", "insort_left", "insort_right"],
  collections: [
    "ChainMap",
    "Counter",
    "OrderedDict",
    "UserDict",
    "UserList",
    "UserString",
    "defaultdict",
    "deque",
    "namedtuple",
  ],
  functools: [
    "WRAPPER_ASSIGNMENTS",
    "WRAPPER_UPDATES",
    "cache",
    "cached_property",
    "cmp_to_key",
    "lru_cache",
    "partial",
    "partialmethod",
    "reduce",
    "singledispatch",
    "singledispatchmethod",
    "total_ordering",
    "update_wrapper",
    "wraps",
  ],
  heapq: [
    "heapify",
    "heappop",
    "heappush",
    "heappushpop",
    "heapreplace",
    "merge",
    "nlargest",
    "nsmallest",
  ],
  itertools: [
    "accumulate",
    "batched",
    "chain",
    "combinations",
    "combinations_with_replacement",
    "compress",
    "count",
    "cycle",
    "dropwhile",
    "filterfalse",
    "groupby",
    "islice",
    "pairwise",
    "permutations",
    "product",
    "repeat",
    "starmap",
    "takewhile",
    "tee",
    "zip_longest",
  ],
  math: [
    "acos",
    "acosh",
    "asin",
    "asinh",
    "atan",
    "atan2",
    "atanh",
    "cbrt",
    "ceil",
    "comb",
    "copysign",
    "cos",
    "cosh",
    "degrees",
    "dist",
    "e",
    "erf",
    "erfc",
    "exp",
    "exp2",
    "expm1",
    "fabs",
    "factorial",
    "floor",
    "fmod",
    "frexp",
    "fsum",
    "gamma",
    "gcd",
    "hypot",
    "inf",
    "isclose",
    "isfinite",
    "isinf",
    "isnan",
    "isqrt",
    "lcm",
    "ldexp",
    "lgamma",
    "log",
    "log10",
    "log1p",
    "log2",
    "modf",
    "nan",
    "nextafter",
    "perm",
    "pi",
    "pow",
    "prod",
    "radians",
    "remainder",
    "sin",
    "sinh",
    "sqrt",
    "sumprod",
    "tan",
    "tanh",
    "tau",
    "trunc",
    "ulp",
  ],
  operator: [
    "abs",
    "add",
    "and_",
    "attrgetter",
    "call",
    "concat",
    "contains",
    "countOf",
    "delitem",
    "eq",
    "floordiv",
    "ge",
    "getitem",
    "gt",
    "iadd",
    "iand",
    "iconcat",
    "ifloordiv",
    "ilshift",
    "imatmul",
    "imod",
    "imul",
    "index",
    "indexOf",
    "inv",
    "invert",
    "ior",
    "ipow",
    "irshift",
    "is_",
    "is_not",
    "isub",
    "itemgetter",
    "itruediv",
    "ixor",
    "le",
    "length_hint",
    "lshift",
    "lt",
    "matmul",
    "methodcaller",
    "mod",
    "mul",
    "ne",
    "neg",
    "not_",
    "or_",
    "pos",
    "pow",
    "rshift",
    "setitem",
    "sub",
    "truediv",
    "truth",
    "xor",
  ],
  random: [
    "Random",
    "SystemRandom",
    "betavariate",
    "binomialvariate",
    "choice",
    "choices",
    "expovariate",
    "gammavariate",
    "gauss",
    "getrandbits",
    "getstate",
    "lognormvariate",
    "normalvariate",
    "paretovariate",
    "randbytes",
    "randint",
    "random",
    "randrange",
    "sample",
    "seed",
    "setstate",
    "shuffle",
    "triangular",
    "uniform",
    "vonmisesvariate",
    "weibullvariate",
  ],
  re: [
    "A",
    "ASCII",
    "DOTALL",
    "I",
    "IGNORECASE",
    "L",
    "LOCALE",
    "M",
    "MULTILINE",
    "Match",
    "NOFLAG",
    "Pattern",
    "RegexFlag",
    "S",
    "U",
    "UNICODE",
    "VERBOSE",
    "X",
    "compile",
    "error",
    "escape",
    "findall",
    "finditer",
    "fullmatch",
    "match",
    "purge",
    "search",
    "split",
    "sub",
    "subn",
    "template",
  ],
  string: [
    "Formatter",
    "Template",
    "ascii_letters",
    "ascii_lowercase",
    "ascii_uppercase",
    "capwords",
    "digits",
    "hexdigits",
    "octdigits",
    "printable",
    "punctuation",
    "whitespace",
  ],
};

/** The node classes the harness sets on the module, when a problem's signature uses them. */
export const HARNESS_GLOBALS = ["ListNode", "TreeNode", "Node"] as const;

/** Which of `ListNode`, `TreeNode` and `Node` a problem's signature gives a solution. */
export function nodeClassesFor(
  problem: Pick<Schemas["ProblemDetail"], "signature" | "design">,
): string[] {
  const methods = [problem.signature, ...(problem.design ?? [])];
  const types: string[] = [];
  for (const method of methods) {
    if (typeof method.returns === "string") types.push(method.returns);
    for (const param of method.params) types.push(param.type);
  }
  const found = new Set<string>();
  for (const ty of types) {
    if (/\b(?:ListNode|CyclicListNode)\b/.test(ty)) found.add("ListNode");
    if (/\bTreeNode\b/.test(ty)) found.add("TreeNode");
    if (/\b(?:RandomListNode|GraphNode)\b/.test(ty)) found.add("Node");
  }
  return [...found];
}

const IDENTIFIER = /^[\w\xa1-\uffff][\w\d\xa1-\uffff]*$/;
const BEFORE = /[\w\xa1-\uffff][\w\d\xa1-\uffff]*/;
const DONT_COMPLETE = new Set(["String", "FormatString", "Comment", "PropertyName"]);
const CONSTANTS_ALREADY_LISTED = new Set(["False", "None", "True"]);

/** Whether the cursor is in a string or comment, or in the name of a keyword argument. */
function inTextOrProperty(context: CompletionContext): boolean {
  const tree = syntaxTree(context.state);
  for (let node: SyntaxNode | null = tree.resolveInner(context.pos, -1); node; node = node.parent) {
    if (DONT_COMPLETE.has(node.name)) return true;
    if (node.type.isTop) break;
  }
  return false;
}

/** `a.` or `a.b`, the member expression the cursor is at the end of, if any. */
function memberExpression(
  context: CompletionContext,
): { member: SyntaxNode; property: SyntaxNode | null } | null {
  const inner = syntaxTree(context.state).resolveInner(context.pos, -1);
  if (inner.name === "PropertyName" && inner.parent?.name === "MemberExpression") {
    return { member: inner.parent, property: inner };
  }
  if (inner.name === "." && inner.parent?.name === "MemberExpression") {
    return { member: inner.parent, property: null };
  }
  return null;
}

/** The name before the dot, when it is a plain name, and where its member starts. */
function memberAt(context: CompletionContext): { name: string; from: number } | null {
  const found = memberExpression(context);
  if (!found) return null;
  const first = found.member.firstChild;
  if (first?.name !== "VariableName") return null;
  return {
    name: context.state.sliceDoc(first.from, first.to),
    from: found.property?.from ?? context.pos,
  };
}

/** The word before the cursor; with `explicit`, an empty range when there is none. */
function wordBefore(context: CompletionContext): { from: number } | null {
  const word = context.matchBefore(BEFORE);
  if (word) return { from: word.from };
  return context.explicit ? { from: context.pos } : null;
}

function optionsOf(labels: readonly string[]): Completion[] {
  return labels.map((label) => ({ label }));
}

function namesSource(globals: readonly string[]): CompletionSource {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const label of [
    ...PYTHON_KEYWORDS.filter((keyword) => !CONSTANTS_ALREADY_LISTED.has(keyword)),
    ...PRELUDE_NAMES,
    ...globals,
  ]) {
    if (seen.has(label)) continue;
    seen.add(label);
    labels.push(label);
  }
  const options = optionsOf(labels);
  return (context) => {
    if (inTextOrProperty(context) || memberExpression(context)) return null;
    const word = wordBefore(context);
    if (!word) return null;
    return { from: word.from, options, validFor: IDENTIFIER };
  };
}

/** The stock builtins and constants, without its snippets: their class block over-indents. */
const builtins: CompletionSource = (context) => {
  if (inTextOrProperty(context) || memberExpression(context)) return null;
  const result = globalCompletion(context);
  // The stock source answers at once; its type also allows a promise.
  if (!result || result instanceof Promise) return null;
  const options = result.options.filter((option) => typeof option.apply !== "function");
  return options.length === 0 ? null : { ...result, options };
};

/** Names defined in the code's scopes. */
const local: CompletionSource = (context) => {
  if (inTextOrProperty(context) || memberExpression(context)) return null;
  return localCompletionSource(context);
};

function enclosingClass(state: CompletionContext["state"], pos: number): SyntaxNode | null {
  for (
    let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1);
    node;
    node = node.parent
  ) {
    if (node.name === "ClassDefinition") return node;
  }
  return null;
}

function selfAttributes(state: CompletionContext["state"], pos: number): string[] {
  const cls = enclosingClass(state, pos);
  const body = cls?.getChild("Body");
  if (!body) return [];
  const names = new Set<string>();
  const addName = (node: SyntaxNode | null) => {
    if (node?.name !== "VariableName") return;
    names.add(state.sliceDoc(node.from, node.to));
  };
  const collectMembers = (node: SyntaxNode) => {
    if (node.name === "MemberExpression") {
      const self = node.firstChild;
      const dot = self?.nextSibling;
      const prop = dot?.nextSibling;
      if (
        self?.name === "VariableName" &&
        state.sliceDoc(self.from, self.to) === "self" &&
        dot?.name === "." &&
        prop?.name === "PropertyName"
      ) {
        names.add(state.sliceDoc(prop.from, prop.to));
      }
    }
    for (let child = node.firstChild; child; child = child.nextSibling) collectMembers(child);
  };
  const collectTargets = (statement: SyntaxNode) => {
    for (let child = statement.firstChild; child; child = child.nextSibling) {
      if (child.name === "AssignOp" || child.name === "UpdateOp") break;
      collectMembers(child);
    }
  };
  const walk = (node: SyntaxNode) => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      // A nested class's `self` is its own.
      if (child.name === "ClassDefinition") continue;
      if (child.name === "AssignStatement" || child.name === "UpdateStatement") {
        collectTargets(child);
      }
      walk(child);
    }
  };
  for (let child = body.firstChild; child; child = child.nextSibling) {
    if (child.name === "FunctionDefinition") addName(child.getChild("VariableName"));
    else if (child.name === "DecoratedStatement") {
      for (let part = child.firstChild; part; part = part.nextSibling) {
        if (part.name === "FunctionDefinition") addName(part.getChild("VariableName"));
      }
    }
  }
  walk(body);
  return [...names].sort();
}

/** Members after a prelude module's dot, and the class's own members after `self.`. */
const dotSource: CompletionSource = (context) => {
  const member = memberAt(context);
  if (!member) return null;
  let labels: readonly string[];
  if (member.name === "self") labels = selfAttributes(context.state, context.pos);
  else labels = STANDARD_MODULE_MEMBERS[member.name] ?? [];
  if (labels.length === 0) return null;
  return { from: member.from, options: optionsOf(labels), validFor: IDENTIFIER };
};

/**
 * Accepts the selected name. When it is the word already typed (`pass`, `return n`) there is nothing
 * to accept: the list closes and the key does what it does without one, so Enter starts a new line.
 */
const acceptOrPass: Command = (view) => {
  const label = selectedCompletion(view.state)?.label;
  const { head } = view.state.selection.main;
  const line = view.state.doc.lineAt(head);
  const word = new RegExp(`${BEFORE.source}$`).exec(line.text.slice(0, head - line.from))?.[0];
  if (label !== undefined && label === word) {
    closeCompletion(view);
    return false;
  }
  return acceptCompletion(view);
};

/** Completion, its keys, and the lists it offers; `globals` are the problem's node classes. */
export function completions(globals: readonly string[] = []): Extension {
  return [
    autocompletion({
      override: [local, builtins, namesSource(globals), dotSource],
      defaultKeymap: false,
      icons: false,
    }),
    Prec.highest(
      keymap.of([
        { key: "Ctrl-Space", run: startCompletion, preventDefault: true },
        { mac: "Alt-`", run: startCompletion, preventDefault: true },
        { mac: "Alt-i", run: startCompletion, preventDefault: true },
        { key: "Escape", run: closeCompletion },
        { key: "ArrowDown", run: moveCompletionSelection(true) },
        { key: "ArrowUp", run: moveCompletionSelection(false) },
        { key: "PageDown", run: moveCompletionSelection(true, "page") },
        { key: "PageUp", run: moveCompletionSelection(false, "page") },
        { key: "Enter", run: acceptOrPass },
        { key: "Tab", run: acceptOrPass },
      ]),
    ),
  ];
}
