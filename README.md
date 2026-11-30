# Rubik’s Cube solver

[![make.fun · Rubik’s Cube solver](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/QGYB/makefun-rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/QGYB/makefun-rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

This dependency-free Node 22 program reads each cube in URFDLB facelet order and writes a solution in the half-turn metric. It uses the make.fun process-driver directory variables when present and otherwise reads from `/input` and writes to `/output`.

```sh
node cli/makefun.mjs grade-local --kit . --bot /path/to/entry --driver process
```

The solver builds its coordinate transitions and pruning tables at startup. The first phase tracks corner twists, edge flips, and the middle-slice edge positions. Sixteen symmetries of the U/D axis reduce the size of that projection. The second phase uses three lower bounds, including the joint distance for the corner permutation and the positions of four selected edges.

The search tries each principal axis and both directions of the cube permutation. It also moves one or two turns across the search boundary, which can expose a shorter suffix in the restricted move group. It budgets work in deterministic search steps and replays the selected solution on the original facelets before writing it.
