# Formatting Blood source

`blood fmt src tests/main.blood` updates source files in place. It uses four spaces per level with a soft limit of 80 Unicode display cells. Wide characters and emoji can take two cells, and combining marks share a cell with their base. It keeps at most one blank line between paragraphs. A nonempty file ends in one line break. `blood new` formats its generated sources and manifests before writing them. Comments, strings and significant line breaks can keep a line over the limit.

During pre-alpha, formatting can change between compiler versions. Pin the same compiler in your editor and CI. When upgrading, review formatting changes separately. With a given version, formatting its output again leaves the bytes unchanged.

## Commands and editors

The language server formats unsaved text. A partial range expands to whole top-level declarations with their docs and attributes. A range covering the entire file uses document formatting, even if it contains only comments. A range in a manifest selects its root expression.

- `blood fmt --print-config` lists the built-in style without reading files. It accepts no paths or other formatting modes.
- `blood fmt --fragment -` formats an expression or sequence of statements from stdin at column zero. You can use `--stdin` instead of `-`, or add `--check` or `--diff`. File operands and `--stdin-filepath` are invalid in this mode. Ordinary stdin, files and named buffers never fall back to fragment parsing.
- Preview a patch with `blood fmt --diff .`. Patch paths must be inside the current directory and contain no control characters. On Unix, all modes reject backslashes in paths. If any file fails, `--diff` emits no patch. Use `blood fmt --check .` for a list of files that need edits. Both leave files untouched and exit 0 for clean input, 1 for pending edits and 2 on error. Add `--json` for the command envelope.
- `blood fmt -` or `blood fmt --stdin` reads a single buffer and prints the result. Use `blood fmt -- -` to format a file named `-`.
- For a named buffer, `blood fmt --stdin-filepath PATH -` selects the grammar by filename while reading only stdin. The path need not exist. For a relative path starting with a dash, use `--stdin-filepath=-name.blood`. The same Unix backslash restriction applies to path hints and named editor buffers. On macOS, an existing regular file uses its stored spelling when available. Only unnamed buffers infer the grammar from the first word. The bare hint `Untitled` means an unnamed Zed buffer. Use `./Untitled` for the file. [Editor setup](../editors/README.md) covers VS Code, Neovim, Helix and Zed.

## Exclusions and file limits

- Put `// fmt: skip` on a line by itself immediately above one top-level declaration, before its docs and attributes. The formatter copies the declaration from its indentation through its last token verbatim. Surrounding whitespace and comments still follow normal rules. A blank line cancels the directive. An inline comment, a string, a member or a manifest cannot trigger it. The source must still parse and pass verification. Range formatting includes attached docs and honors the same exclusions.
- Put a `.bloodfmtignore` file in a project or subdirectory to exclude files and subtrees. Each line names a literal path relative to that file, such as `src/bindings.blood` or `fixtures/generated/`. Use slash separators. A final slash is optional. Matching uses exact path components. Blank lines, surrounding whitespace and lines starting with `#` are ignored. Absolute paths, empty components, `.`, `..`, backslashes, colons, `*`, `?` and leading `!` are invalid.
- Ancestor rules accumulate from the filesystem root. An excluded directory is never traversed. Even explicit files are skipped in write, check and diff modes. Named stdin returns the input unchanged and the language server sends no edits. Unnamed stdin has no path to exclude. An unreadable or invalid ignore file stops formatting under it.
- Directory walks include `package.blood` and `workspace.blood`. They skip links, hidden entries and directories named `target`, `dist`, `node_modules`, `generated` or `scratch`. Explicit paths can select files skipped by the directory walk. Rules in `.bloodfmtignore` still apply. Symlinks are refused when named directly.
- Input and output are each limited to 16 MiB per file. The formatter rejects invalid files and verifies syntax and stability before replacing a file. A batch can update valid files even when another file fails.

## Layout rules

A trailing closure keeps its binders and `=>` on the call’s opening line or beside the closing parenthesis of a wrapped call. A sole argument such as a record can share both delimiter lines with its caller. A short suffix such as `) + 1` can stay together when the operand wraps.

The formatter fits nested expressions at the column where they start. It keeps line breaks that separate arguments or statements and puts multiple effect clauses on separate lines after an explicit return type. For example, moving `-1` up next to `a` in `apply(a` followed by `-1)` would turn two arguments into subtraction. A trailing comma in `all`, `race` or `race_ok` puts each concurrent arm on its own line. Separate closing angles such as `Box<Box<u8> >` keep a space so they remain two tokens.

The formatter first tries an inline layout. When a value fits on the next line, it can break after `=` and leave the value intact. Otherwise it looks for breaks inside the value. For example, `Point { x: 1, y: 2, z: 3 }.z` includes the final `.z` in the width. The same rule applies to struct and enum variant fields. Field attributes, record updates and multiline children force breaks. Nonempty function bodies and match arms expand. Inline lists drop optional trailing commas. A singleton tuple keeps its comma. Long expressions normally break before `&&`, `||`, `|` and `??` and after other operators, subject to comments and grammar.

For example, this assignment needs only one break.

```blood
    let manifest =
        here.package || here.swift || here.gradle || here.cargo || here.python
```

- A simple value like `if ready { a } else { b }` can stay inline. An `else if` ladder puts each branch body on its own lines.
- A call or record with at least two directly nested, nonempty calls, records or conditional branches expands if its delimited contents, including both delimiters, exceed 56 cells. This separates dense sibling expressions while keeping simple calls and records compact.
- An array that needs multiple lines packs short names and literals into rows. Each item must fit in 12 cells, including the minus sign on a negative number. The formatter reserves room for commas. Comments, implicit separators and complex elements keep their own lines.
- A match guard that would overflow starts on a continuation line before `if`. When an `if`, `while`, `for` or `match` header wraps, its opening brace starts a new line where the grammar permits.
- An inline comment stays attached to its token. If even that token and the comment cannot fit, the formatter allows the overflow. A comment between method calls separates two independently measured parts of the chain.
- A blank line separates top-level declarations, including the namespace and first item. Consecutive constants or type aliases can stay together. Separation comes before the attached docs or attributes. The formatter writes `/// ` before doc text and `///` for an empty paragraph line. The parser checks that the Markdown content and attachment are unchanged, including indentation and hard breaks.

## Checking the source formatter

Run the CI selection first. For a larger campaign, sweep native parser seeds and fuzz the pure
layout transitions in the VM.

```sh
blood test compiler/{drive,lsp,print}/format_tests.blood compiler/print/format/*_tests.blood
blood test --seeds 8:128 -k 'format grammar differential' compiler/print/format/property_tests.blood
blood test --fuzz 256 -k 'format stack fuzz' compiler/print/format/model_tests.blood
```

The grammar generates source and expected text together. Each native seed runs 32 fresh
`verify.check` trials plus pinned regressions. A refusal fails the trial. Rerun a seed with
`--seed N`. To keep a minimized failure, add the inner `bt1_` token to `pinned` and update
the expected accepted count. The VM test takes its tape directly, so its token goes to
`blood test --replay TOKEN`.

The finite model checks the real push, pop and gap decisions against a sequence of at most three
frames with three possible endpoints. Only an exhausted graph counts as proved. The seeded tests
sample other depths, source forms and widths. Neither result proves the entire formatter correct.

## Mutation testing

The [formatter mutation check](../.github/workflows/format-mutations.yml) runs weekly and
on manual dispatch. To run it locally from the repository root, use the installed Blood
compiler with its bundled standard library. Point `BLOOD` at a [local build](compiler-workflow.md#the-loop)
from this checkout.

```sh
BLOOD_JOBS=3 BLOOD=/tmp/blood-dev blood run --dev tools/format-mutations.blood
```

The [tool](../tools/format-mutations.blood) uses Git and tar to unpack **committed HEAD**
into a temporary directory. It runs the formatter tests with a private store and verdict
caching disabled, applies each of 27 changes separately, then checks the restored source.
Each replacement must match exactly once. When a rule changes, update its replacement
to keep testing the same fault.

Only a test failure in a complete run of the baseline selection counts as a kill.
If all tests pass for a mutation, the tool reports a survivor and exits 1 after the
campaign. Invalid runs stop with exit 2. Check for a stale match, a failed baseline,
a compiler refusal, a missing or skipped test, a crash or a timeout before interpreting
the result. This sample checks specific rules and does not measure overall coverage.

## Layout work

To compare layout work on identical inputs, save the files and their absolute paths once and
reuse that list for both revisions. This example selects 50 compiler files.

```sh
mkdir -p scratch
git ls-files 'compiler/*.blood' | head -50 | sed "s|^|$PWD/|" > scratch/format-sample
BLOOD_FORMAT_SAMPLE="$PWD/scratch/format-sample" blood test --engine native --show-output compiler/print/format/work_tests.blood
```

The test counts passes through stability, files needing a third pass, tokens visited by the main
layout walk and group evaluations including chain rechecks. It reads the native allocation counters
around the same verified format call. Keep the compiler build and target the same for comparisons.
