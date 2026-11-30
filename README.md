# Rubik's Cube solver

[![make.fun](https://make.fun/badge.svg)](https://make.fun/c/rubiks-cube-solver-01-run-20261129)

A dependency-free two-phase solver for the 3×3×3 cube, written in erasable TypeScript for Node 22.18 or later.

## Usage

```sh
node main.ts
```

The entry reads `/input/<id>/cube.txt` and writes `/output/<id>/solution.txt`. Input is a 54-letter facelet string in U, R, F, D, L, B order. Output is a space-separated sequence in half-turn metric, where a quarter turn, half turn, or inverse quarter turn each counts as one move.

For a local run, from the entry directory:

```sh
MAKEFUN_INPUT_DIR="$KIT/practice/input" \
MAKEFUN_OUTPUT_DIR=/tmp/rubiks-output \
node main.ts
```

## Search

The solver derives clockwise facelet permutations from the cube geometry and uses them to construct cubie moves. It builds coordinate transitions and pruning tables once per process. Each pruning table stores the exact distance to the goal in a projected state graph, computed by breadth-first search.

- Phase one searches for a position with oriented corners and edges and all four equatorial edges in the equatorial slice. Its bounds pair corner twist with slice occupancy, edge flip with slice occupancy, and corner twist with edge flip. A reverse index enumerates exact endings of up to four moves in these coordinates.
- Phase two searches using U and D turns and R, F, L, and B half turns. Its bounds pair the four slice-edge permutations with the corner and eight UD-edge permutations.
- The search deepens phase-one prefixes across all three axes and both the original and inverse cube. At each subgroup entry it iterates phase-two depth from its lower bound up to the length that can improve the incumbent. Part of the budget also explores positions shifted by a single turn, which becomes an extra move at the solution boundary.
- Each cube gets a four-million-node search budget. Fixed probe order and node limits make the output deterministic. The budget can leave shorter solutions unexplored. The solver replays the selected sequence on the original facelets before writing it.

## Verification

The kit checker replayed all 10 practice solutions. The kit scorer returned **759,541 / 1,000,000**. Scores and gaps below use the pars in the supplied manifest.

| Cube | Moves | Par | Moves over par |
| --- | ---: | ---: | ---: |
| i001 | 16 | 14 | 2 |
| i002 | 18 | 15 | 3 |
| i003 | 18 | 14 | 4 |
| i004 | 19 | 14 | 5 |
| i005 | 17 | 16 | 1 |
| i006 | 16 | 14 | 2 |
| i007 | 19 | 14 | 5 |
| i008 | 19 | 15 | 4 |
| i009 | 18 | 16 | 2 |
| i010 | 17 | 15 | 2 |
| Mean | 17.7 | 14.7 | 3.0 |

The longest solution was 19 moves and the largest gap was five. The brief lists pars of 14, 15, and 16 for i008, i009, and i010, respectively. Those pars give a mean gap of 3.1 moves and a largest gap of five.

The two full practice runs took 29.749 s and 27.118 s wall time with byte-identical outputs (`diff -r`). The checker also accepted the solved cube and all 18 one-move scrambles, with zero moves and one move respectively.

The kit generator produced 20 fresh scrambles of 16–18 moves using xorshift32 seeded with `0x6a09e667` and rejection sampling for each inclusive integer draw. The checker accepted all 20 solutions. The batch took 56.306 s wall time and averaged 18.0 moves, with a maximum of 20. The average and largest gaps over par were 3.0 and 6 moves.

Local timings include table construction and file I/O. The available runtime was Node 24.22.1, pinned to one CPU with `taskset`. Docker was unavailable, so scoring ran directly with the kit scorer:

```sh
MAKEFUN_OUTPUT_DIR=/tmp/rubiks-output \
MAKEFUN_REFERENCE_DIR="$KIT/practice/reference" \
MAKEFUN_SCORES_DIR=/tmp/rubiks-scores \
node "$KIT/program/scorer/score.ts"
```
