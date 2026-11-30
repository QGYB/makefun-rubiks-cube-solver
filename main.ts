import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const faces = 'URFDLB';
const solved = Array.from(faces, face => face.repeat(9)).join('');
type Vector = [number, number, number];
const normals: Vector[] = [[0,1,0], [1,0,0], [0,0,1], [0,-1,0], [-1,0,0], [0,0,-1]];
const right: Vector[] = [[1,0,0], [0,0,-1], [1,0,0], [1,0,0], [0,0,1], [-1,0,0]];
const down: Vector[] = [[0,0,1], [0,-1,0], [0,-1,0], [0,0,-1], [0,-1,0], [0,-1,0]];
const dot = (a: Vector, b: Vector) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const add = (a: Vector, b: Vector): Vector => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
const scale = (a: Vector, s: number): Vector => [a[0]*s, a[1]*s, a[2]*s];
const cross = (a: Vector, b: Vector): Vector =>
  [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const stickers = Array.from({length: 54}, (_, i) => {
  const face = (i / 9) | 0;
  return {
    normal: normals[face],
    position: add(normals[face], add(scale(right[face], i%3-1), scale(down[face], ((i%9)/3|0)-1))),
  };
});
function stickerIndex(position: Vector, normal: Vector) {
  const face = normals.findIndex(axis => dot(axis, normal) === 1);
  return 9*face + 3*(dot(position, down[face])+1) + dot(position, right[face])+1;
}

const corners = ['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const edges = ['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
function slots(names: string[]) {
  return names.map(name => {
    const axes = Array.from(name, face => normals[faces.indexOf(face)]);
    const position = axes.reduce(add, [0,0,0]);
    return axes.map(axis => stickerIndex(position, axis));
  });
}
const cornerSlots = slots(corners);
const edgeSlots = slots(edges);
function decodePieces(state: string, positions: number[][], names: string[]) {
  const permutation = [];
  const orientation = [];
  for (const position of positions) {
    const colors = position.map(index => state[index]).join('');
    let turned = colors;
    for (let spin = 0; spin < position.length; spin++) {
      const piece = names.indexOf(turned);
      if (piece >= 0) {
        permutation.push(piece);
        orientation.push(spin);
        break;
      }
      turned = turned.slice(1) + turned[0];
    }
  }
  if (new Set(permutation).size !== positions.length) throw new Error('Invalid cube pieces');
  return [permutation, orientation];
}
function decode(state: string) {
  const [cp, co] = decodePieces(state, cornerSlots, corners);
  const [ep, eo] = decodePieces(state, edgeSlots, edges);
  return {cp, co, ep, eo};
}
const moveCount = 18;
const indices = Array.from({length: moveCount}, (_, i) => i);
const faceOf = indices.map(move => (move / 3) | 0);
const inverseMove = indices.map(move => move + 2 - 2*(move%3));
const stickerMoves = indices.map(move => {
  const axis = normals[faceOf[move]];
  const permutation = new Uint8Array(54);
  const rotate = (v: Vector) => add(scale(axis, dot(axis, v)), cross(v, axis));
  for (const [source, sticker] of stickers.entries()) {
    let {position, normal} = sticker;
    if (dot(position, axis) === 1) {
      for (let turn = 0; turn <= move%3; turn++) {
        position = rotate(position);
        normal = rotate(normal);
      }
    }
    permutation[stickerIndex(position, normal)] = source;
  }
  return permutation;
});
function turn(state: string, move: number) {
  return Array.from(stickerMoves[move], source => state[source]).join('');
}
const moves = indices.map(move => decode(turn(solved, move)));
const restricted = indices.filter(move => faceOf[move]%3 === 0 || move%3 === 1);
const phaseTwoWidth = restricted.length;

function rankOrientation(values: number[], radix: number) {
  let rank = 0;
  for (let i = 0; i < values.length-1; i++) rank = rank*radix + values[i];
  return rank;
}
function orientationTable(length: number, radix: number, corner: boolean) {
  const size = radix**(length-1);
  const table = new Uint16Array(size*moveCount);
  const values = new Array<number>(length);
  for (let rank = 0; rank < size; rank++) {
    let quotient = rank;
    let sum = 0;
    for (let i = length-2; i >= 0; i--) {
      values[i] = quotient%radix;
      sum += values[i];
      quotient = (quotient/radix)|0;
    }
    values[length-1] = (length*radix-sum)%radix;
    for (const m of indices) {
      const permutation = corner ? moves[m].cp : moves[m].ep;
      const delta = corner ? moves[m].co : moves[m].eo;
      let next = 0;
      for (let i = 0; i < length-1; i++) next = next*radix + (values[permutation[i]]+delta[i])%radix;
      table[rank*moveCount+m] = next;
    }
  }
  return table;
}

const sliceMasks = [0xf00];
for (let mask = 0; mask < 4096; mask++) {
  let count = 0;
  for (let bits = mask; bits; bits &= bits-1) count++;
  if (count === 4 && mask !== 0xf00) sliceMasks.push(mask);
}
const sliceRank = new Uint16Array(4096);
sliceMasks.forEach((mask, rank) => { sliceRank[mask] = rank; });

function sliceTable() {
  const table = new Uint16Array(sliceMasks.length*moveCount);
  for (const [rank, mask] of sliceMasks.entries()) {
    for (const m of indices) {
      let next = 0;
      for (let i = 0; i < 12; i++) next |= ((mask >> moves[m].ep[i]) & 1) << i;
      table[rank*moveCount+m] = sliceRank[next];
    }
  }
  return table;
}

const factorial = [1,1,2,6,24,120,720,5040,40320];
const popcount = new Uint8Array(256);
for (let i = 1; i < 256; i++) popcount[i] = popcount[i >>> 1]+(i & 1);
function rankPermutation(values: ArrayLike<number>, offset: number, length: number) {
  let rank = 0;
  let seen = 0;
  for (let i = 0; i < length; i++) {
    const value = values[offset+i] & (length-1);
    const bit = 1 << value;
    rank = rank*(length-i) + value-popcount[seen & (bit-1)];
    seen |= bit;
  }
  return rank;
}
function permutationTable(length: number, offset: number, corner: boolean, options = restricted) {
  const width = options.length;
  const table = new Uint16Array(factorial[length]*width);
  const next = new Array<number>(length);
  for (let rank = 0; rank < factorial[length]; rank++) {
    let remainder = rank;
    const unused = Array.from({length}, (_, i) => i);
    const values = [];
    for (let i = length-1; i >= 0; i--) {
      const index = (remainder/factorial[i])|0;
      values.push(unused.splice(index, 1)[0]);
      remainder %= factorial[i];
    }
    for (let index = 0; index < width; index++) {
      const move = moves[options[index]];
      const permutation = corner ? move.cp : move.ep;
      for (let i = 0; i < length; i++) next[i] = values[permutation[i+offset]-offset];
      table[rank*width+index] = rankPermutation(next, 0, length);
    }
  }
  return table;
}

// Distances in the product of two projected coordinates are admissible lower bounds.
function distances(a: Uint16Array, b: Uint16Array, width: number) {
  const stride = b.length/width;
  const size = a.length/width*stride;
  const depth = new Uint8Array(size).fill(255);
  const queue = new Uint32Array(size);
  depth[0] = 0;
  let tail = 1;
  for (let head = 0; head < tail; head++) {
    const coordinate = queue[head];
    const x = ((coordinate/stride)|0)*width;
    const y = (coordinate%stride)*width;
    const nextDepth = depth[coordinate]+1;
    for (let m = 0; m < width; m++) {
      const next = a[x+m]*stride + b[y+m];
      if (depth[next] === 255) {
        depth[next] = nextDepth;
        queue[tail++] = next;
      }
    }
  }
  return depth;
}

const twist = orientationTable(8, 3, true);
const flip = orientationTable(12, 2, false);
const slice = sliceTable();
const cornerPerm = permutationTable(8, 0, true);
const edgePerm = permutationTable(8, 0, false);
const slicePerm = permutationTable(4, 8, false);
const cornerAll = permutationTable(8, 0, true, indices);
const orderedSlice = new Uint16Array(12**4*18);
const orderedToPerm = new Uint8Array(12**4);
const encodePositions = (a: number, b: number, c: number, d: number) => ((a*12+b)*12+c)*12+d;
const edgeDestinations = moves.map(move => move.ep.map((_, pos) => move.ep.indexOf(pos)));
for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) {
  if (a === b) continue;
  for (let c = 0; c < 12; c++) {
    if (c === a || c === b) continue;
    for (let d = 0; d < 12; d++) {
      if (d === a || d === b || d === c) continue;
      const coordinate = encodePositions(a,b,c,d);
      for (const m of indices) {
        const to = edgeDestinations[m];
        orderedSlice[coordinate*18+m] = encodePositions(to[a],to[b],to[c],to[d]);
      }
      if (Math.min(a,b,c,d) >= 8) {
        const perm = [];
        [a,b,c,d].forEach((position, piece) => { perm[position-8] = piece; });
        orderedToPerm[coordinate] = rankPermutation(perm, 0, 4);
      }
    }
  }
}
const cornerSlice = distances(cornerPerm, slicePerm, phaseTwoWidth);
const edgeSlice = distances(edgePerm, slicePerm, phaseTwoWidth);

// The sixteen signed coordinate maps preserving the U/D axis also preserve
// the phase-one goal. Canonicalize the slice mask first, then its orientations.
const sliceImages = Array.from({length: 495}, () => new Uint16Array(16));
const flipAdjust = Array.from({length: 495}, () => new Uint16Array(16));
const symmetricTwist = new Uint16Array(2187*16);
const symmetricFlip = new Uint16Array(2048*16);
const piecePositions = (pieces: string[]) => pieces.map(piece =>
  Array.from(piece, f => normals[faces.indexOf(f)]).reduce(add, [0,0,0]));
const cornerPositions = piecePositions(corners);
const edgePositions = piecePositions(edges);
function symmetry(sym: number, v: Vector): Vector {
  return [(sym & 1 ? -1 : 1)*v[sym & 8 ? 2 : 0], (sym & 2 ? -1 : 1)*v[1],
    (sym & 4 ? -1 : 1)*v[sym & 8 ? 0 : 2]];
}

for (let sym = 0; sym < 16; sym++) {
  const swap = sym >>> 3;
  const sx = sym & 1 ? -1 : 1;
  const sy = sym & 2 ? -1 : 1;
  const sz = sym & 4 ? -1 : 1;
  const sign = sx*sy*sz*(swap ? -1 : 1);
  const mapPositions = (positions: Vector[]) => positions.map(v => {
    const image = symmetry(sym, v);
    return positions.findIndex(w => dot(w, image) === dot(image, image));
  });
  const cp = mapPositions(cornerPositions);
  const ep = mapPositions(edgePositions);
  const power = [729,243,81,27,9,3,1,0];
  const edgeBit = (pos: number) => 2048 >>> (pos+1);
  for (let t = 0; t < 2187; t++) {
    let remainder = t;
    let sum = 0;
    let image = 0;
    for (let i = 6; i >= 0; i--) {
      const value = remainder%3;
      sum += value;
      image += ((3+sign*value)%3)*power[cp[i]];
      remainder = (remainder/3)|0;
    }
    symmetricTwist[t*16+sym] = image + ((24-sign*sum)%3)*power[cp[7]];
  }
  for (let f = 0; f < 2048; f++) {
    let image = 0;
    let parity = 0;
    for (let i = 0; i < 11; i++) {
      if (!(f & edgeBit(i))) continue;
      image |= edgeBit(ep[i]);
      parity ^= 1;
    }
    symmetricFlip[f*16+sym] = image | parity*edgeBit(ep[11]);
  }
  for (const [s, mask] of sliceMasks.entries()) {
    let image = 0;
    let adjust = 0;
    for (let i = 0; i < 12; i++) {
      const pieceInSlice = (mask >>> i) & 1;
      image |= pieceInSlice << ep[i];
      if (swap && pieceInSlice !== +(i >= 8)) adjust |= edgeBit(ep[i]);
    }
    sliceImages[s][sym] = sliceRank[image];
    flipAdjust[s][sym] = adjust;
  }
}

const representatives = Array.from({length: 495}, (_, s) => Math.min(...sliceImages[s]));
const canonicalSym = representatives.map((rep, s) =>
  indices.slice(0, 16).filter(sym => sliceImages[s][sym] === rep));
const orbitPairs: number[] = [];
const pairMap = new Uint32Array(495*2048);
const orbitStabilizer: number[] = [];
const stabilizers = new Map<number, number>();
const twistClasses: number[] = [];
function normalizeFlip(s: number, f: number, sym: number) {
  return symmetricFlip[f*16+sym] ^ flipAdjust[s][sym];
}
for (let s = 0; s < 495; s++) {
  if (representatives[s] !== s) continue;
  for (let f = 0; f < 2048; f++) {
    let mask = 0;
    for (const sym of canonicalSym[s]) {
      const image = normalizeFlip(s, f, sym);
      if (image < f) { mask = 0; break; }
      if (image === f) mask |= 1 << sym;
    }
    if (!mask) continue;
    let base = stabilizers.get(mask);
    if (base === undefined) {
      base = twistClasses.length;
      stabilizers.set(mask, base);
      for (let t = 0; t < 2187; t++) {
        let min = t;
        for (let sym = 1; sym < 16; sym++) {
          if (mask & (1 << sym)) min = Math.min(min, symmetricTwist[t*16+sym]);
        }
        twistClasses.push(min);
      }
    }
    pairMap[s*2048+f] = orbitPairs.length*16;
    orbitPairs.push(s*2048+f);
    orbitStabilizer.push(base);
  }
}
for (let s = 0; s < 495; s++) {
  for (let f = 0; f < 2048; f++) {
    let min = 2048;
    let map = 0;
    for (const sym of canonicalSym[s]) {
      const image = normalizeFlip(s, f, sym);
      if (image < min) { min = image; map = sym; }
    }
    pairMap[s*2048+f] = pairMap[representatives[s]*2048+min] + map;
  }
}
const normalizedTwist = Uint16Array.from(twistClasses);
const stabilizerOffset = Uint32Array.from(orbitStabilizer);
function canonical(t: number, f: number, s: number) {
  const mapped = pairMap[s*2048+f];
  const orbit = mapped >>> 4;
  const image = symmetricTwist[t*16+(mapped & 15)];
  return orbit*2187 + normalizedTwist[stabilizerOffset[orbit]+image];
}
const exactDepth = 8;
const triple = new Uint8Array(Math.ceil(orbitPairs.length*2187/2));
function buildTriple() {
  triple[0] = 1;
  for (let layer = 1; layer <= exactDepth; layer++) {
    for (let i = 0; i < triple.length; i++) {
      const pair = triple[i];
      if ((pair & 15) !== layer && (pair >>> 4) !== layer) continue;
      for (let sub = 0; sub < 2; sub++) {
        if (((pair >>> (sub*4)) & 15) !== layer) continue;
        const index = i*2+sub;
        const representative = orbitPairs[(index/2187)|0];
        const s = (representative >>> 11)*18;
        const f = (representative & 2047)*18;
        const t = (index%2187)*18;
        for (let m = 0; m < 18; m++) {
          const next = canonical(twist[t+m], flip[f+m], slice[s+m]);
          const shift = (next & 1)*4;
          if (!(triple[next >>> 1] & (15 << shift))) triple[next >>> 1] |= (layer+1) << shift;
        }
      }
    }
  }
}
buildTriple();

// Each transition carries the symmetry needed to normalize its new edge pair.
// Distances are duplicated across a pair's stabilizer so that the search can
// retain its exact frame without another normalization of the twist.
const pairTurns = new Uint32Array(orbitPairs.length*18);
for (let orbit = 0; orbit < orbitPairs.length; orbit++) {
  const pair = orbitPairs[orbit];
  const s = (pair >>> 11)*18;
  const f = (pair & 2047)*18;
  for (let m = 0; m < 18; m++) pairTurns[orbit*18+m] = pairMap[slice[s+m]*2048+flip[f+m]];
  const offset = stabilizerOffset[orbit];
  for (let t = 0; t < 2187; t++) {
    const image = normalizedTwist[offset+t];
    if (image === t) continue;
    const source = orbit*2187+image;
    const destination = orbit*2187+t;
    const value = (triple[source >>> 1] >>> ((source & 1)*4)) & 15;
    triple[destination >>> 1] |= value << ((destination & 1)*4);
  }
}
const symmetryMoves = new Uint8Array(16*18);
const symmetryProducts = new Uint8Array(16*16);
for (let a = 0; a < 16; a++) {
  const sign = ((a ^ (a >>> 1) ^ (a >>> 2) ^ (a >>> 3)) & 1) ? -1 : 1;
  for (const m of indices) {
    const image = symmetry(a, normals[faceOf[m]]);
    const face = normals.findIndex(axis => dot(image, axis) === 1);
    symmetryMoves[a*18+m] = 3*face+(sign === 1 ? m%3 : 2-m%3);
  }
  for (let b = 0; b < 16; b++) {
    for (let c = 0; c < 16; c++) {
      if (normals.slice(0, 3).every(v => dot(symmetry(c, v), symmetry(a, symmetry(b, v))) === 1)) {
        symmetryProducts[a*16+b] = c;
        break;
      }
    }
  }
}

const allowed = Array.from({length: 7}, (_, previous) =>
  indices.filter(m => faceOf[m] !== previous && faceOf[m]+3 !== previous));
const allowedRestricted = allowed.map(list =>
  restricted.map((m, index) => list.includes(m) ? index : -1).filter(index => index >= 0));
const normalizedOptions = Array.from({length: 16}, (_, sym) =>
  allowed.map(list => list.reduce((mask, m) => mask | (1 << symmetryMoves[sym*18+m]), 0)));
const rawMove = new Uint8Array(16*18);
for (let sym = 0; sym < 16; sym++) {
  for (const m of indices) rawMove[sym*18+symmetryMoves[sym*18+m]] = m;
}
const outside = indices.reduce((mask, m) => restricted.includes(m) ? mask : mask | (1 << m), 0);

// Cache the moves that fit an exact remaining phase-one depth, before
// intersecting with the previous-face rule in the current frame.
const cacheSize = 1 << 20;
const cacheKeys = new Uint32Array(cacheSize);
const cacheMoves = new Uint32Array(cacheSize);
function fittingMoves(t: number, orbit: number, left: number) {
  const key = (orbit*2187+t)*16+left;
  const hash = Math.imul(key ^ (key >>> 16), 0x45d9f3b) & (cacheSize-1);
  if (cacheKeys[hash] === key) return cacheMoves[hash];
  let mask = 0;
  const remaining = left-1;
  for (let m = 0; m < 18; m++) {
    const next = pairTurns[orbit*18+m];
    const nextT = symmetricTwist[twist[t*18+m]*16+(next & 15)];
    const index = (next >>> 4)*2187+nextT;
    const value = (triple[index >>> 1] >>> ((index & 1)*4)) & 15;
    if (value !== 0 && value <= remaining+1) mask |= 1 << m;
  }
  cacheKeys[hash] = key;
  cacheMoves[hash] = mask;
  return mask;
}

// The two cyclic coordinate rotations put each of the three opposite-face pairs on U/D.
const frames = [0, 1, 2].map(cycle => {
  const rotate = (v: Vector): Vector => [v[cycle], v[(cycle+1)%3], v[(cycle+2)%3]];
  const colorMap = normals.map(axis => normals.findIndex(other => dot(rotate(axis), other) === 1));
  const map = stickers.map(({position, normal}) => stickerIndex(rotate(position), rotate(normal)));
  return {
    into(state: string) {
      const out = new Array<string>(54);
      for (let i = 0; i < 54; i++) out[map[i]] = faces[colorMap[faces.indexOf(state[i])]];
      return out.join('');
    },
    out: indices.map(m => 3*colorMap.indexOf(faceOf[m]) + m%3),
  };
});
type Cubies = ReturnType<typeof decode>;
function invert(cube: Cubies): Cubies {
  const cp = new Array<number>(8);
  const co = new Array<number>(8);
  const ep = new Array<number>(12);
  const eo = new Array<number>(12);
  cube.cp.forEach((piece, position) => { cp[piece] = position; co[piece] = (3-cube.co[position])%3; });
  cube.ep.forEach((piece, position) => { ep[piece] = position; eo[piece] = cube.eo[position]; });
  return {cp, co, ep, eo};
}

function multiply(cube: Cubies, move: Cubies): Cubies {
  return {
    cp: move.cp.map(from => cube.cp[from]),
    co: move.cp.map((from, to) => (cube.co[from]+move.co[to])%3),
    ep: move.ep.map(from => cube.ep[from]),
    eo: move.ep.map((from, to) => cube.eo[from]^move.eo[to]),
  };
}

const nodeBudget = 12_000_000;
const cleanupBudget = 350_000;
const preMoves = indices.filter(m => !restricted.includes(m));
const tails = [
  [[]],
  preMoves.map(m => [m]),
  preMoves.flatMap(m => allowed[faceOf[m]].map(n => [m,n])),
];
function solve(state: string) {
  const bases = frames.flatMap(frame => {
    const cube = decode(frame.into(state));
    return [cube, invert(cube)].map((base, reversed) => ({base, reversed, frame}));
  });
  const groups = tails.map(options => bases.flatMap(({base, reversed, frame}) =>
    options.map(tail => {
      let cube = base;
      for (let i = tail.length-1; i >= 0; i--) cube = multiply(moves[tail[i]], cube);
      return {
        cubies: cube, reversed, frame, tail,
        t: rankOrientation(cube.co, 3),
        f: rankOrientation(cube.eo, 2),
        s: sliceRank[cube.ep.reduce((mask, piece, pos) => mask | (+(piece >= 8) << pos), 0)],
      };
    })));
  const roots = groups[0];
  const path = new Uint8Array(40);
  const ep = new Uint8Array(40*12);
  let nodes = 0;
  let limit = nodeBudget;
  let best: number[] | undefined;
  let bound = 32;
  let phaseOneDepth = 0;
  let root = roots[0];
  let extra = 0;
  let first = true;
  let currentPrefix = 0;
  let firstMove = -1;

  function phaseTwo(c: number, e: number, s: number, left: number, previous: number, depth: number): boolean {
    if (nodes >= limit && best) return false;
    nodes++;
    if (cornerSlice[c*24+s] > left || edgeSlice[e*24+s] > left) return false;
    if (left === 0) return true;
    const options = allowedRestricted[previous];
    for (let i = 0; i < options.length; i++) {
      const index = options[i];
      const move = restricted[index];
      path[depth] = move;
      if (phaseTwo(cornerPerm[c*phaseTwoWidth+index], edgePerm[e*phaseTwoWidth+index],
        slicePerm[s*phaseTwoWidth+index], left-1, faceOf[move], depth+1)) return true;
    }
    return false;
  }
  function record(length: number) {
    let candidate = Array.from(path.subarray(0, length));
    candidate.push(...root.tail);
    candidate = candidate.map(m => root.frame.out[m]);
    if (root.reversed) candidate = candidate.reverse().map(m => inverseMove[m]);
    best = candidate;
    bound = candidate.length;
    if (bound <= 16) limit = Math.min(limit, nodes+650_000);
    else if (bound === 17) limit = Math.min(limit, nodes+2_000_000);
    return true;
  }
  function complete(previous: number, c: number, order: number) {
    const s = orderedToPerm[order];
    const cornerBound = cornerSlice[c*24+s];
    if (cornerBound >= bound-phaseOneDepth-extra) return false;
    for (let depth = currentPrefix; depth < phaseOneDepth; depth++) {
      const move = moves[path[depth]];
      for (let i = 0; i < 12; i++) ep[(depth+1)*12+i] = ep[depth*12+move.ep[i]];
    }
    currentPrefix = phaseOneDepth;
    const e = rankPermutation(ep, phaseOneDepth*12, 8);
    const lower = Math.max(cornerBound, edgeSlice[e*24+s]);
    for (let left = lower; left < bound-phaseOneDepth-extra; left++) {
      if (!phaseTwo(c, e, s, left, previous, phaseOneDepth)) continue;
      return record(phaseOneDepth+left);
    }
    return false;
  }
  function phaseOne(t: number, orbit: number, sym: number, left: number, previous: number, depth: number,
    corner: number, order: number): boolean {
    if ((nodes >= limit && best) || bound <= phaseOneDepth+extra) return false;
    nodes++;
    if (left === 0) return complete(previous, corner, order);
    let options = normalizedOptions[sym][previous];
    if (left <= exactDepth+1) options &= fittingMoves(t, orbit, left);
    if (left === 1) options &= outside;
    if (depth === 0 && firstMove >= 0) options &= 1 << symmetryMoves[sym*18+firstMove];
    for (; options && (nodes < limit || !best); options &= options-1) {
      const mappedMove = 31-Math.clz32(options & -options);
      const move = rawMove[sym*18+mappedMove];
      if (depth < currentPrefix) currentPrefix = depth;
      path[depth] = move;
      const nextCorner = cornerAll[corner*18+move];
      const nextOrder = orderedSlice[order*18+move];
      if (left === 1) {
        if (bound <= phaseOneDepth+extra) break;
        nodes++;
        if (complete(faceOf[move], nextCorner, nextOrder) && first) return true;
        continue;
      }
      const next = pairTurns[orbit*18+mappedMove];
      const change = next & 15;
      const nextTwist = symmetricTwist[twist[t*18+mappedMove]*16+change];
      const improved = phaseOne(nextTwist, next >>> 4, symmetryProducts[change*16+sym],
        left-1, faceOf[move], depth+1, nextCorner, nextOrder);
      if (improved && (first || bound <= phaseOneDepth+extra)) return true;
    }
    return false;
  }
  function searchRoot(depth: number) {
    const mapped = pairMap[root.s*2048+root.f];
    const sym = mapped & 15;
    const t = symmetricTwist[root.t*16+sym];
    const index = (mapped >>> 4)*2187+t;
    const value = (triple[index >>> 1] >>> ((index & 1)*4)) & 15;
    if (depth <= exactDepth && (value === 0 || value > depth+1)) return;
    ep.set(root.cubies.ep);
    currentPrefix = 0;
    const e = root.cubies.ep;
    phaseOne(t, mapped >>> 4, sym, depth, 6, 0, rankPermutation(root.cubies.cp, 0, 8),
      encodePositions(e.indexOf(8), e.indexOf(9), e.indexOf(10), e.indexOf(11)));
  }

  // Establish an incumbent quickly, then make full passes at each split depth.
  for (let depth = 0; depth <= 12 && !best; depth++) {
    phaseOneDepth = depth;
    root = roots[0];
    searchRoot(depth);
  }
  first = false;
  for (let depth = 0; depth <= 11 && depth < bound && nodes < limit; depth++) {
    phaseOneDepth = depth;
    extra = 0;
    for (root of roots) searchRoot(depth);
    for (extra = 1; extra <= 2; extra++) {
      phaseOneDepth = depth-2*extra;
      if (phaseOneDepth < 5) continue;
      for (root of groups[extra]) searchRoot(phaseOneDepth);
    }
  }
  if (best && nodes < limit) {
    const incumbent = best.slice();
    const order = roots.map(candidate => {
      const preferred = candidate.reversed ? inverseMove[incumbent.at(-1)!] : incumbent[0];
      const mapped = candidate.frame.out.indexOf(preferred);
      return [mapped, ...indices.filter(m => m !== mapped)];
    });
    extra = 0;
    for (let bucket = 0; bucket < 18 && nodes < limit; bucket++) {
      phaseOneDepth = 12;
      for (let i = 0; i < roots.length && nodes < limit; i++) {
        root = roots[i];
        firstMove = order[i][bucket];
        searchRoot(phaseOneDepth);
      }
    }
    firstMove = -1;
    for (let depth = 12; depth < bound && nodes < limit; depth++) {
      extra = 1;
      phaseOneDepth = depth-2;
      for (root of groups[1]) searchRoot(phaseOneDepth);
      extra = 2;
      phaseOneDepth = depth-4;
      for (root of groups[2]) searchRoot(phaseOneDepth);
      extra = 0;
      phaseOneDepth = depth+1;
      for (root of roots) searchRoot(phaseOneDepth);
    }
  }

  // The three phase-one projections also bound an unrestricted search.
  // This covers short paths with no useful phase-two suffix on any axis.
  const axisMoves = frames.map(axis => indices.map(move => axis.out.indexOf(move)));
  const directBudget = nodes+cleanupBudget;
  const key = new Int32Array(60);
  const frame = new Uint8Array(60);
  let windowState = solved;
  function direct(left: number, previous: number, depth: number): boolean {
    nodes++;
    if (left === 0) {
      let replay = windowState;
      for (let i = 0; i < depth; i++) replay = turn(replay, path[i]);
      return replay === solved;
    }
    const options = allowed[previous];
    const remaining = left-1;
    const offset = 3*depth;
    for (let i = 0; i < options.length && nodes < directBudget; i++) {
      nodes++;
      const move = options[i];
      let passes = true;
      for (let axis = 0; axis < 3; axis++) {
        const old = key[offset+axis];
        const sym = frame[offset+axis];
        const mapped = symmetryMoves[sym*18+axisMoves[axis][move]];
        const next = pairTurns[((old/2187)|0)*18+mapped];
        const change = next & 15;
        const index = (next >>> 4)*2187+symmetricTwist[twist[(old%2187)*18+mapped]*16+change];
        if (remaining <= exactDepth) {
          const value = (triple[index >>> 1] >>> ((index & 1)*4)) & 15;
          if (value === 0 || value > remaining+1) { passes = false; break; }
        }
        key[offset+3+axis] = index;
        frame[offset+3+axis] = symmetryProducts[change*16+sym];
      }
      if (!passes) continue;
      path[depth] = move;
      if (direct(remaining, faceOf[move], depth+1)) return true;
    }
    return false;
  }
  if (best) {
    for (let width = 2; width <= Math.min(13, best.length) && nodes < directBudget; width++) {
      for (let start = 0; start+width <= best.length && nodes < directBudget; start++) {
        windowState = best.slice(start, start+width).reduce(turn, solved);
        for (let axis = 0; axis < 3; axis++) {
          const cube = decode(frames[axis].into(windowState));
          const s = sliceRank[cube.ep.reduce((mask, piece, pos) => mask | (+(piece >= 8) << pos), 0)];
          const f = rankOrientation(cube.eo, 2);
          const t = rankOrientation(cube.co, 3);
          const mapped = pairMap[s*2048+f];
          frame[axis] = mapped & 15;
          key[axis] = (mapped >>> 4)*2187+symmetricTwist[t*16+(mapped & 15)];
        }
        if (windowState === solved) {
          best.splice(start, width);
          start = -1;
        } else if (direct(width-1, 6, 0)) {
          const replacement = Array.from(path.subarray(0, width-1)).reverse().map(m => inverseMove[m]);
          best.splice(start, width, ...replacement);
          start = -1;
        }
      }
    }
  }
  if (!best || best.reduce(turn, state) !== solved) throw new Error('Cube solution failed replay');
  return best.map(move => faces[faceOf[move]] + ['', '2', "'"][move%3]).join(' ');
}

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(input).filter(name => /^i[0-9]{3}$/.test(name)).sort()) {
  const state = readFileSync(join(input, id, 'cube.txt'), 'utf8').trim();
  const solution = solve(state);
  mkdirSync(join(output, id), {recursive: true});
  writeFileSync(join(output, id, 'solution.txt'), solution + '\n');
}
