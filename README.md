# Rubik’s Cube solver

[![make.fun](https://make.fun/badge.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261129)

This dependency-free solver generates sticker permutations from the cube’s
three-dimensional geometry, then derives cubie moves and coordinate tables
from those permutations.

Phase one searches for zero corner twist, zero edge flip, and four slice edges
in the U/D equatorial slice. A breadth-first table records distances to that
subgroup through depth eight. Sixteen symmetries that preserve the U/D axis
reduce the table's memory use. A bounded cache stores which moves fit the
remaining depth.

Phase two permits U and D turns and side half turns. Breadth-first distances
for corner permutation and slice permutation, and for edge permutation and
slice permutation, bound each completion search. The solver keeps the
shortest incumbent it finds across several split depths, across all three
axes, in both directions, and with up to two extra moves at the far end.
A small unrestricted search tries shorter replacements for windows in the
incumbent. All search cutoffs count nodes.

## Run

Use Node 22.18 or later. Pass the input and output roots as environment
variables or use the defaults of `/input` and `/output`.

```sh
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

Each instance is a directory such as `i001` with a `cube.txt` containing
54 facelets in U, R, F, D, L, B order. The solver replays every answer on
the original stickers before writing space-separated HTM moves to
`<output>/<id>/solution.txt`.

## Verify

Run twice into separate output directories and compare them with `diff -r`.
To verify the practice run with the kit, invoke the scorer against the
first output directory and the kit's practice reference.

```sh
MAKEFUN_OUTPUT_DIR=/path/to/output \
MAKEFUN_REFERENCE_DIR="$KIT/practice/reference" \
MAKEFUN_SCORES_DIR=/path/to/scores \
node "$KIT/program/scorer/score.ts"
```
