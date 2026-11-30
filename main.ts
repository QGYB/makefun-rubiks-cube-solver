import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const faces = 'URFDLB';
const home = Array.from(faces, f => f.repeat(9)).join('');
const corners = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const edges = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const cornerFacelets = [
  [8,9,20], [6,18,38], [0,36,47], [2,45,11],
  [29,26,15], [27,44,24], [33,53,42], [35,17,51],
];
const edgeFacelets = [
  [5,10], [7,19], [3,37], [1,46], [32,16], [28,25],
  [30,43], [34,52], [23,12], [21,41], [50,39], [48,14],
];

function readCube(stickers: string) {
  function pieces(slots: number[][], labels: string[]) {
    const permutation: number[] = [];
    const orientation: number[] = [];
    for (const slot of slots) {
      const colors = slot.map(i => stickers[i]).join('');
      const piece = labels.findIndex(label => {
        const doubled = label + label;
        return doubled.indexOf(colors) >= 0;
      });
      if (piece < 0) throw new Error('Invalid cube piece');
      permutation.push(piece);
      orientation.push(colors.indexOf(labels[piece][0]));
    }
    return { permutation, orientation };
  }
  const c = pieces(cornerFacelets, corners);
  const e = pieces(edgeFacelets, edges);
  return { cp: c.permutation, co: c.orientation, ep: e.permutation, eo: e.orientation };
}

type Cube = ReturnType<typeof readCube>;
type Vector = [number, number, number];
const normal: Vector[] = [[0,1,0], [1,0,0], [0,0,1], [0,-1,0], [-1,0,0], [0,0,-1]];
const right: Vector[] = [[1,0,0], [0,0,-1], [1,0,0], [1,0,0], [0,0,1], [-1,0,0]];
const down: Vector[] = [[0,0,1], [0,-1,0], [0,-1,0], [0,0,-1], [0,-1,0], [0,-1,0]];
const range = (size: number) => Array.from({ length: size }, (_, i) => i);
const moveIds = range(18);
const axes = range(6);
const face = moveIds.map(m => Math.floor(m / 3));
const inverse = moveIds.map(m => 3 * face[m] + 2 - m % 3);
const dot = (a: Vector, b: Vector) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const positions: Vector[] = range(54).map(i => {
  const f = Math.floor(i / 9);
  const u = i % 3 - 1;
  const v = Math.floor(i % 9 / 3) - 1;
  return [0,1,2].map(k => normal[f][k] + u*right[f][k] + v*down[f][k]) as Vector;
});
function stickerAt(p: Vector, f: number) {
  return f*9 + 3*(1+dot(p, down[f])) + 1+dot(p, right[f]);
}
function quarter(v: Vector, axis: Vector): Vector {
  const projection = dot(v, axis);
  return [
    projection*axis[0] + v[1]*axis[2] - v[2]*axis[1],
    projection*axis[1] + v[2]*axis[0] - v[0]*axis[2],
    projection*axis[2] + v[0]*axis[1] - v[1]*axis[0],
  ];
}
const stickerTurns = moveIds.map(m => {
  const axis = normal[face[m]];
  const result = range(54);
  for (let i = 0; i < 54; i++) {
    let p = positions[i];
    if (dot(p, axis) !== 1) continue;
    let n = normal[Math.floor(i / 9)];
    for (let k = 0; k <= m % 3; k++) {
      p = quarter(p, axis);
      n = quarter(n, axis);
    }
    result[stickerAt(p, normal.findIndex(v => dot(v,n) === 1))] = i;
  }
  return result;
});
const turn = (s: string, m: number) => stickerTurns[m].map(i => s[i]).join('');
const moves = moveIds.map(m => readCube(turn(home, m)));
const subgroup = moveIds.filter(m => face[m] % 3 === 0 || m % 3 === 1);
const sideTurns = moveIds.filter(m => !subgroup.includes(m));

function compose(a: Cube, b: Cube): Cube {
  return {
    cp: b.cp.map(i => a.cp[i]),
    co: b.cp.map((i, j) => (a.co[i]+b.co[j])%3),
    ep: b.ep.map(i => a.ep[i]),
    eo: b.ep.map((i, j) => a.eo[i]^b.eo[j]),
  };
}
function invert(cube: Cube): Cube {
  const cp = range(8).map(i => cube.cp.indexOf(i));
  const ep = range(12).map(i => cube.ep.indexOf(i));
  return { cp, ep, co: cp.map(i => (3-cube.co[i])%3), eo: ep.map(i => cube.eo[i]) };
}
function facelets(cube: Cube) {
  const stickers = [...home];
  for (let i = 0; i < 8; i++) {
    for (let j = 0; j < 3; j++) {
      stickers[cornerFacelets[i][(j+cube.co[i])%3]] = corners[cube.cp[i]][j];
    }
  }
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 2; j++) {
      stickers[edgeFacelets[i][j^cube.eo[i]]] = edges[cube.ep[i]][j];
    }
  }
  return stickers.join('');
}
const views = range(3).map(rotation => {
  const rotate = (v: Vector): Vector => [v[rotation], v[(rotation+1)%3], v[(rotation+2)%3]];
  const colors = normal.map(v => normal.findIndex(n => dot(rotate(v),n) === 1));
  const mapping = positions.map((p, i) => stickerAt(rotate(p), colors[Math.floor(i/9)]));
  return {
    decode(state: string) {
      const transformed = Array<string>(54);
      for (let i = 0; i < 54; i++) transformed[mapping[i]] = faces[colors[faces.indexOf(state[i])]];
      return readCube(transformed.join(''));
    },
    from: moveIds.map(m => 3*colors.indexOf(face[m])+m%3),
  };
});

function orientationRank(values: ArrayLike<number>, base: number) {
  let rank = 0;
  for (let i = 0; i < values.length-1; i++) rank = rank*base+values[i];
  return rank;
}
function orientationValues(rank: number, count: number, base: number) {
  const result = new Uint8Array(count);
  let sum = 0;
  for (let i = count-2; i >= 0; i--) {
    result[i] = rank % base;
    sum += result[i];
    rank = Math.floor(rank/base);
  }
  result[count-1] = (base-sum%base)%base;
  return result;
}
function orientationTurns(count: number, base: number) {
  const domain = base**(count-1);
  const table = new Uint16Array(domain*18);
  const pieceMoves = moves.map(c => count === 8 ? [c.cp, c.co] : [c.ep, c.eo]);
  for (let rank = 0; rank < domain; rank++) {
    const old = orientationValues(rank, count, base);
    for (let m = 0; m < 18; m++) {
      const [from, delta] = pieceMoves[m];
      let next = 0;
      for (let i = 0; i < count-1; i++) next = next*base+(old[from[i]]+delta[i])%base;
      table[rank*18+m] = next;
    }
  }
  return table;
}
const twistCount = 2187;
const flipCount = 2048;
const twistTurns = orientationTurns(8, 3);
const flipTurns = orientationTurns(12, 2);
const bits = new Uint8Array(4096);
for (let i = 1; i < bits.length; i++) bits[i] = bits[i >>> 1] + (i & 1);
const masks = [3840, ...range(3840).filter(i => bits[i] === 4)];
const maskIndex = new Uint16Array(4096);
for (let i = 0; i < masks.length; i++) maskIndex[masks[i]] = i;
function sliceOf(cube: Cube) {
  return maskIndex[cube.ep.reduce((mask, piece, i) => mask | (piece >= 8 ? 1 << i : 0), 0)];
}
const sliceTurns = new Uint16Array(masks.length*18);
for (let i = 0; i < masks.length; i++) {
  for (let m = 0; m < 18; m++) {
    const after = moves[m].ep.reduce((mask, from, to) => mask | ((masks[i] >>> from & 1) << to), 0);
    sliceTurns[i*18+m] = maskIndex[after];
  }
}

const factorial = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function permutationRank(array: ArrayLike<number>, start: number, count: number, base = 0) {
  let seen = 0;
  let rank = 0;
  for (let i = 0; i < count-1; i++) {
    const piece = array[start+i]-base;
    const bit = 1 << piece;
    rank = rank*(count-i) + piece - bits[seen & (bit-1)];
    seen |= bit;
  }
  return rank;
}
function permutationTurns(count: number, from: number, options: number[], corner: boolean) {
  const table = new Uint16Array(factorial[count]*options.length);
  const forwards = options.map(m => (corner ? moves[m].cp : moves[m].ep)
    .slice(from, from+count).map(i => i-from));
  const perm = new Uint8Array(count);
  const next = new Uint8Array(count);
  for (let rank = 0; rank < factorial[count]; rank++) {
    let rest = rank;
    const pool = range(count);
    for (let i = 0; i < count; i++) {
      const weight = factorial[count-1-i];
      perm[i] = pool.splice(Math.floor(rest/weight), 1)[0];
      rest %= weight;
    }
    for (let j = 0; j < forwards.length; j++) {
      for (let i = 0; i < count; i++) next[i] = perm[forwards[j][i]];
      table[rank*forwards.length+j] = permutationRank(next, 0, count);
    }
  }
  return table;
}
const width = subgroup.length;
const cornerTurns = permutationTurns(8, 0, moveIds, true);
const groupCorners = Uint16Array.from({length: 40320*width}, (_, i) =>
  cornerTurns[18*Math.floor(i/width)+subgroup[i%width]]);
const groupEdges = permutationTurns(8, 0, subgroup, false);
const groupSlice = permutationTurns(4, 8, subgroup, false);
function inversePermutations(count: number) {
  const inverse = new Uint16Array(factorial[count]);
  const sets = new Uint8Array(inverse.length);
  const positions = new Uint8Array(count);
  for (let rank = 0; rank < inverse.length; rank++) {
    const pool = range(count);
    let rest = rank;
    let mask = 0;
    for (let i = 0; i < count; i++) {
      const weight = factorial[count-1-i];
      const piece = pool.splice(Math.floor(rest/weight),1)[0];
      rest %= weight;
      positions[piece] = i;
      if (piece < 4) mask |= 1 << i;
    }
    inverse[rank] = permutationRank(positions,0,count);
    sets[rank] = mask;
  }
  return {inverse,sets};
}
const edgeRanks = inversePermutations(8);
const sliceRanks = inversePermutations(4);
function groupDistances(a: Uint16Array, b: Uint16Array) {
  const stride = b.length/width;
  const size = a.length/width*stride;
  const distances = new Uint8Array(size).fill(255);
  const queue = new Uint32Array(size);
  distances[0] = 0;
  let end = 1;
  for (let read = 0; read < end; read++) {
    const index = queue[read];
    const rowA = Math.floor(index/stride)*width;
    const rowB = index%stride*width;
    const depth = distances[index]+1;
    for (let m = 0; m < width; m++) {
      const next = a[rowA+m]*stride+b[rowB+m];
      if (distances[next] === 255) {
        distances[next] = depth;
        queue[end++] = next;
      }
    }
  }
  return distances;
}
const cornerDistance = groupDistances(groupCorners, groupSlice);
const edgeDistance = groupDistances(groupEdges, groupSlice);

// Edge positions plus flips are quotiented by the 16 isometries preserving
// the U/D axis. A transition includes the change of coordinates for twists.
function transform(v: Vector, code: number): Vector {
  return [
    v[code & 8 ? 2 : 0] * (code & 1 ? -1 : 1),
    v[1] * (code & 2 ? -1 : 1),
    v[code & 8 ? 0 : 2] * (code & 4 ? -1 : 1),
  ];
}
const symmetries = range(16);
const colorsBySymmetry = symmetries.map(s => normal.map(v =>
  normal.findIndex(n => dot(n, transform(v,s)) === 1)));
const moveBySymmetry = colorsBySymmetry.map((colors, s) => moveIds.map(m =>
  3*colors[face[m]] + (bits[s] & 1 ? 2-m%3 : m%3)));
const product = symmetries.map(a => symmetries.map(b => colorsBySymmetry.findIndex(image =>
  axes.every(f => image[f] === colorsBySymmetry[a][colorsBySymmetry[b][f]]))));
function pieceImages(names: string[], colors: number[]) {
  return names.map(label => {
    const translated = Array.from(label, letter => faces[colors[faces.indexOf(letter)]]);
    return names.findIndex(name => translated.every(letter => name.includes(letter)));
  });
}
const twistImage = new Uint16Array(twistCount*16);
const flipImage = new Uint16Array(flipCount*16);
const sliceImage = new Uint16Array(masks.length*16);
const flipCorrection = new Uint16Array(masks.length*16);
for (const s of symmetries) {
  const cp = pieceImages(corners, colorsBySymmetry[s]);
  const ep = pieceImages(edges, colorsBySymmetry[s]);
  const ternary = [729,243,81,27,9,3,1,0];
  const binary = range(12).map(i => 1024 >>> i);
  for (let t = 0; t < twistCount; t++) {
    const values = orientationValues(t, 8, 3);
    let image = 0;
    for (let i = 0; i < 8; i++) {
      image += ternary[cp[i]] * (bits[s] & 1 ? (3-values[i])%3 : values[i]);
    }
    twistImage[t*16+s] = image;
  }
  for (let f = 0; f < flipCount; f++) {
    let image = (bits[f] & 1)*binary[ep[11]];
    for (let i = 0; i < 11; i++) if (f & binary[i]) image |= binary[ep[i]];
    flipImage[f*16+s] = image;
  }
  for (let i = 0; i < masks.length; i++) {
    let image = 0;
    let correction = 0;
    for (let at = 0; at < 12; at++) {
      const inSlice = masks[i] >>> at & 1;
      image |= inSlice << ep[at];
      if ((s & 8) && inSlice !== Number(at >= 8)) correction |= binary[ep[at]];
    }
    sliceImage[i*16+s] = maskIndex[image];
    flipCorrection[i*16+s] = correction;
  }
}
const edgeOrbit = new Uint32Array(masks.length*flipCount).fill(0xffffffff);
const orbitRepresentatives: number[] = [];
const stabilizer: number[] = [];
for (let key = 0; key < edgeOrbit.length; key++) {
  if (edgeOrbit[key] !== 0xffffffff) continue;
  const edge = key & 2047;
  const start = (key >>> 11)*16;
  const index = orbitRepresentatives.length;
  orbitRepresentatives.push(key);
  let fixed = 0;
  for (const s of symmetries) {
    const image = sliceImage[start+s]*flipCount + (flipImage[edge*16+s]^flipCorrection[start+s]);
    const undo = product[s].indexOf(0);
    if (edgeOrbit[image] === 0xffffffff) edgeOrbit[image] = (index << 4) | undo;
    if (image === key) fixed |= 1 << s;
  }
  stabilizer.push(fixed);
}
const orbitTurns = new Uint32Array(orbitRepresentatives.length*18);
for (let o = 0; o < orbitRepresentatives.length; o++) {
  const key = orbitRepresentatives[o];
  for (let m = 0; m < 18; m++) {
    const s = sliceTurns[(key >>> 11)*18+m];
    const f = flipTurns[(key & 2047)*18+m];
    orbitTurns[o*18+m] = edgeOrbit[s*flipCount+f];
  }
}
const stabilizerMaps = new Map<number, Uint16Array>();
const normalizeTwist = stabilizer.map(mask => {
  if (mask === 1) return undefined;
  let table = stabilizerMaps.get(mask);
  if (!table) {
    const fixed = symmetries.filter(s => mask & (1 << s));
    table = Uint16Array.from({length: twistCount}, (_, t) =>
      Math.min(...fixed.map(s => twistImage[t*16+s])));
    stabilizerMaps.set(mask, table);
  }
  return table;
});

const projectionDepth = 8;
const projection = new Uint8Array(Math.ceil(orbitRepresentatives.length*twistCount/2));
function projectedDistance(key: number) {
  return projection[key >>> 1] >>> (4*(key & 1)) & 15;
}
function setProjected(key: number, distance: number) {
  projection[key >>> 1] |= distance << (4*(key & 1));
}
function buildProjection() {
  setProjected(0, 1);
  let frontier = new Uint32Array([0]);
  for (let depth = 1; depth <= projectionDepth; depth++) {
    if (depth === projectionDepth) {
      // Visit one orbit at a time. For a fixed move every twist in an
      // orbit writes to the same destination row of the distance table.
      frontier.sort();
      const successors = new Uint16Array(twistCount);
      for (let begin = 0; begin < frontier.length;) {
        const orbit = Math.floor(frontier[begin]/twistCount);
        const start = orbit*twistCount;
        let end = begin+1;
        while (end < frontier.length && frontier[end] < start+twistCount) end++;
        for (let read = begin; read < end; read++) successors[read-begin] = (frontier[read]-start)*18;
        for (let m = 0; m < 18; m++) {
          const transition = orbitTurns[orbit*18+m];
          const onto = transition >>> 4;
          const row = onto*twistCount;
          const change = transition & 15;
          const normalized = normalizeTwist[onto];
          for (let i = 0; i < end-begin; i++) {
            const image = twistImage[twistTurns[successors[i]+m]*16+change];
            const destination = row+(normalized ? normalized[image] : image);
            if (projectedDistance(destination) === 0) setProjected(destination,depth+1);
          }
        }
        begin = end;
      }
      break;
    }
    let next = new Uint32Array(depth < projectionDepth ? frontier.length*5 : 0);
    let appended = 0;
    for (const key of frontier) {
      const orbit = Math.floor(key/twistCount);
      const twist = key%twistCount;
      for (let m = 0; m < 18; m++) {
        const transition = orbitTurns[orbit*18+m];
        const onto = transition >>> 4;
        const image = twistImage[twistTurns[twist*18+m]*16+(transition & 15)];
        const canonical = normalizeTwist[onto]?.[image] ?? image;
        const destination = onto*twistCount+canonical;
        if (projectedDistance(destination) !== 0) continue;
        setProjected(destination, depth+1);
        if (appended === next.length) {
          const grown = new Uint32Array(2*next.length);
          grown.set(next);
          next = grown;
        }
        next[appended++] = destination;
      }
    }
    frontier = next.subarray(0, appended);
  }
  // Duplicate stabilizer images so the search can use frame-relative twists.
  for (let o = 0; o < normalizeTwist.length; o++) {
    const map = normalizeTwist[o];
    if (!map) continue;
    for (let t = 0; t < twistCount; t++) {
      if (map[t] !== t) setProjected(o*twistCount+t, projectedDistance(o*twistCount+map[t]));
    }
  }
}
buildProjection();

// The full corner pattern uses all signed coordinate permutations.
// Rotating the U/D reference changes the local orientation zero for each
// position and each occupant. Their difference corrects the rotated twist.
const axisOrders = [[0,1,2], [1,2,0], [2,0,1], [0,2,1], [2,1,0], [1,0,2]];
const cornerSymmetries = axisOrders.flatMap((order, i) => range(8).map(signs => {
  const colors = normal.map(v => {
    const image = order.map((axis, j) => (signs & (1 << j) ? -1 : 1)*v[axis]) as Vector;
    return normal.findIndex(n => dot(n,image) === 1);
  });
  const positions = pieceImages(corners,colors);
  const shift = corners.map((name, j) => corners[positions[j]].indexOf(faces[colors[faces.indexOf(name[0])]]));
  return {colors,positions,shift,sign: (Number(i >= 3)+bits[signs])%2 ? -1 : 1};
}));
const cornerSymCount = cornerSymmetries.length;
const cornerOrbit = new Uint16Array(40320).fill(65535);
const cornerFrame = new Uint8Array(40320);
const cornerShift = new Uint16Array(40320);
const cornerReps: number[] = [];
const cornerFixed: [number,number][][] = [];
const cornerPower = [729,243,81,27,9,3,1,0];

for (let rank = 0; rank < 40320; rank++) {
  if (cornerOrbit[rank] !== 65535) continue;
  const perm = new Uint8Array(8);
  const pool = range(8);
  const next = new Uint8Array(8);
  let rest = rank;
  for (let i = 0; i < 8; i++) {
    const weight = factorial[7-i];
    perm[i] = pool.splice(Math.floor(rest/weight),1)[0];
    rest %= weight;
  }
  const orbit = cornerReps.length;
  const fixed: [number,number][] = [];
  cornerReps.push(rank);
  cornerFixed.push(fixed);
  for (let s = 0; s < cornerSymCount; s++) {
    const map = cornerSymmetries[s];
    const back = cornerSymmetries.findIndex(other =>
      axes.every(f => other.colors[map.colors[f]] === f));
    for (let i = 0; i < 8; i++) next[map.positions[i]] = map.positions[perm[i]];
    const image = permutationRank(next,0,8);
    const undo = cornerSymmetries[back];
    let correction = 0;
    for (let i = 0; i < 8; i++) {
      correction += ((undo.shift[i]-undo.shift[next[i]]+3)%3)*cornerPower[undo.positions[i]];
    }
    if (image === rank && s !== 0) fixed.push([back,correction]);
    if (cornerOrbit[image] === 65535) {
      cornerOrbit[image] = orbit;
      cornerFrame[image] = back;
      cornerShift[image] = correction;
    }
  }
}
const cornerTwistSym = new Uint16Array(twistCount*cornerSymCount);
for (let t = 0; t < twistCount; t++) {
  const values = orientationValues(t,8,3);
  for (let s = 0; s < cornerSymCount; s++) {
    const {positions,sign} = cornerSymmetries[s];
    let image = 0;
    for (let i = 0; i < 8; i++) image += ((3+sign*values[i])%3)*cornerPower[positions[i]];
    cornerTwistSym[t*cornerSymCount+s] = image;
  }
}
const ternarySum = new Uint8Array(81*81);
for (let a = 0; a < 81; a++) {
  for (let b = 0; b < 81; b++) {
    let value = 0;
    for (const power of [1,3,9,27]) value += ((Math.floor(a/power)+Math.floor(b/power))%3)*power;
    ternarySum[a*81+b] = value;
  }
}
function transformCornerTwist(t: number, s: number, correction: number) {
  const image = cornerTwistSym[t*cornerSymCount+s];
  if (!correction) return image;
  return 81*ternarySum[Math.floor(image/81)*81+Math.floor(correction/81)]+
    ternarySum[image%81*81+correction%81];
}
const cornerStabilizers = cornerFixed.map(fixed => fixed.length === 0 ? undefined :
  Uint16Array.from({length: twistCount}, (_, t) => {
    let key = t;
    for (const [sym,shift] of fixed) key = Math.min(key,transformCornerTwist(t,sym,shift));
    return key;
  }));
const cornerPattern = new Uint8Array(cornerReps.length*twistCount).fill(255);
function cornerPatternKey(permutation: number, twist: number) {
  const orbit = cornerOrbit[permutation];
  const image = transformCornerTwist(twist,cornerFrame[permutation],cornerShift[permutation]);
  return orbit*twistCount+(cornerStabilizers[orbit]?.[image] ?? image);
}
function buildCornerPattern() {
  const queue = new Uint32Array(cornerPattern.length);
  cornerPattern[0] = 0;
  let size = 1;
  for (let read = 0; read < size; read++) {
    const key = queue[read];
    const row = cornerReps[Math.floor(key/twistCount)]*18;
    const twist = key%twistCount*18;
    const distance = cornerPattern[key]+1;
    for (let m = 0; m < 18; m++) {
      const next = cornerPatternKey(cornerTurns[row+m],twistTurns[twist+m]);
      if (cornerPattern[next] !== 255) continue;
      cornerPattern[next] = distance;
      queue[size++] = next;
    }
  }
}
buildCornerPattern();

const edgeSets = [15, ...range(256).filter(value => value !== 15 && bits[value] === 4)];
const edgeSetIndex = new Uint8Array(256);
edgeSets.forEach((mask, i) => { edgeSetIndex[mask] = i; });
const setTurns = Uint16Array.from({length: edgeSets.length*width}, (_, index) => {
  const source = edgeSets[Math.floor(index/width)];
  const move = moves[subgroup[index%width]];
  let result = 0;
  for (let i = 0; i < 8; i++) result |= (source >>> move.ep[i] & 1) << i;
  return edgeSetIndex[result];
});
const mixedDistance = groupDistances(groupCorners, setTurns);
const groupHalfTurn = axes.map(f => subgroup.indexOf(f*3+1));
const tailInitialTurns = sideTurns.filter(m => m%3 === 0);
const allowed = range(7).map(last => moveIds.filter(m => face[m] !== last && face[m]+3 !== last));
const allowedGroup = allowed.map(options => range(width).filter(j => options.includes(subgroup[j])));
const groupStarts = range(7).map(last => range(width).filter(j => face[subgroup[j]] !== last));
const allowedLocal = moveBySymmetry.map(mapping => allowed.map(options =>
  options.reduce((mask, m) => mask | 1 << mapping[m], 0)));
const moveFromLocal = moveBySymmetry.map(mapping => moveIds.map(m => mapping.indexOf(m)));
const moveToView = views.map(view => moveIds.map(m => view.from.indexOf(m)));
const intoView = moveToView.map(row => Uint8Array.from(row));
const intoFrame = Uint8Array.from(moveBySymmetry.flat());
const outsideMask = sideTurns.reduce((mask, m) => mask | 1 << m, 0);
const moveCache = new Uint32Array(1 << 20);
const cacheTags = new Uint32Array(moveCache.length);
const twistAfterTurn = new Uint16Array(twistCount*18*16);
for (let i = 0; i < twistCount*18; i++) {
  const source = twistTurns[i]*16;
  for (let s = 0; s < 16; s++) twistAfterTurn[i*16+s] = twistImage[source+s];
}
const frameAfterTurn = Uint8Array.from(product.flat());
const rawTurn = Uint8Array.from(moveFromLocal.flat());
const inverseFrame = Uint8Array.from(product.map(row => row.indexOf(0)));
if (orbitRepresentatives.length > 65536) throw new Error('Projection orbit exceeds its encoding');

function packedProjection(cube: Cube) {
  const code = edgeOrbit[sliceOf(cube)*flipCount+orientationRank(cube.eo,2)];
  const frame = code & 15;
  const twist = twistImage[orientationRank(cube.co,3)*16+frame];
  return ((code >>> 4) << 16) | (twist << 4) | frame;
}
function moveProjection(code: number, move: number) {
  const frame = code & 15;
  const local = intoFrame[frame*18+move];
  const step = orbitTurns[(code >>> 16)*18+local];
  const change = step & 15;
  const twist = twistAfterTurn[(code >>> 4 & 4095)*288+local*16+change];
  return ((step >>> 4) << 16) | (twist << 4) | frameAfterTurn[change*16+frame];
}
function packedDistance(code: number) {
  return projectedDistance((code >>> 16)*twistCount+(code >>> 4 & 4095));
}

function possibleTurns(orbit: number, twist: number, left: number) {
  const key = 16*(orbit*twistCount+twist)+left;
  const index = Math.imul(key ^ (key >>> 15), 0x9e3779b1) & (moveCache.length-1);
  if (cacheTags[index] === key) return moveCache[index];
  let mask = 0;
  const turn = twist*288;
  const start = orbit*18;
  for (let m = 0; m < 18; m++) {
    const step = orbitTurns[start+m];
    const next = (step >>> 4)*twistCount + twistAfterTurn[turn+16*m+(step & 15)];
    const distance = projectedDistance(next);
    if (distance && distance <= left) mask |= 1 << m;
  }
  cacheTags[index] = key;
  moveCache[index] = mask;
  return mask;
}

const destinations = moves.map(m => range(12).map(i => m.ep.indexOf(i)));
const sliceOrderTurns = new Uint16Array(20736*18);
const sliceFinalRank = new Uint8Array(20736);
const orderedSlice = (a: number, b: number, c: number, d: number) => ((a*12+b)*12+c)*12+d;
for (const a of range(12)) for (const b of range(12)) for (const c of range(12)) for (const d of range(12)) {
  if (new Set([a,b,c,d]).size !== 4) continue;
  const order = orderedSlice(a,b,c,d);
  for (const m of moveIds) {
    const to = destinations[m];
    sliceOrderTurns[order*18+m] = orderedSlice(to[a],to[b],to[c],to[d]);
  }
  if (Math.min(a,b,c,d) >= 8) {
    const pieces = range(4).map(i => [a,b,c,d].indexOf(8+i));
    sliceFinalRank[order] = permutationRank(pieces, 0, 4);
  }
}

function solve(state: string): number[] {
  if (state === home) return [];
  const roots = views.flatMap(view => {
    const original = view.decode(state);
    return [original, invert(original)].map((cube, direction) => ({cube, view, direction}));
  });
  const prefixes = [
    [[]],
    sideTurns.map(m => [m]),
    sideTurns.flatMap(m => allowed[face[m]].map(n => [m,n])),
  ];
  function buildStart(root: typeof roots[number], tail: number[], paired = false) {
    const cube = tail.reduceRight((value, m) => compose(moves[m], value), root.cube);
    const code = edgeOrbit[sliceOf(cube)*flipCount+orientationRank(cube.eo,2)];
    const frame = code & 15;
    const orbit = code >>> 4;
    const twist = twistImage[orientationRank(cube.co,3)*16+frame];
    const e = cube.ep;
    return {
      ...root, cube, tail, paired, frame, orbit, twist,
      lower: projectedDistance(orbit*twistCount+twist)-1,
      corner: permutationRank(cube.cp,0,8),
      order: orderedSlice(e.indexOf(8),e.indexOf(9),e.indexOf(10),e.indexOf(11)),
    };
  }
  const starts = prefixes.map(group => roots.flatMap(root => group.map(tail => buildStart(root,tail))));
  const path = new Uint8Array(40);
  const edgesAtDepth = new Uint8Array(path.length*12);
  const otherKey = [new Uint32Array(path.length), new Uint32Array(path.length)];
  const otherDepth = new Int8Array(2);
  let otherRootReady = false;
  let edgeDepth = 0;
  let split = 0;
  let first = true;
  let remaining = 6_000_000;
  let best: number[] = [];
  let bound = 32;
  let start = starts[0][0];
  let rootMove = -1;
  let tailLength = 0;

  function projectedFits(depth: number, maximum: number) {
    if (!otherRootReady) {
      const stickers = facelets(start.cube);
      for (let axis = 0; axis < 2; axis++) {
        otherKey[axis][0] = packedProjection(views[axis+1].decode(stickers));
      }
      otherRootReady = true;
    }
    for (let axis = 0; axis < 2; axis++) {
      const keys = otherKey[axis];
      const mapping = intoView[axis+1];
      for (let i = otherDepth[axis]; i < depth; i++) {
        keys[i+1] = moveProjection(keys[i],mapping[path[i]]);
      }
      otherDepth[axis] = depth;
      const distance = packedDistance(keys[depth]);
      if (!distance || distance > maximum+1) return false;
    }
    return true;
  }

  function finish(c: number, e: number, s: number, set: number, left: number, last: number, depth: number): boolean {
    if (--remaining < 0 && !first) return false;
    if (cornerDistance[c*24+s] > left || edgeDistance[e*24+s] > left ||
        mixedDistance[c*70+set] > left) return false;
    if (left === 0) return true;
    const options = depth === split ? groupStarts[last] : allowedGroup[last];
    for (let i = 0; i < options.length; i++) {
      const m = options[i];
      path[depth] = subgroup[m];
      if (finish(groupCorners[c*width+m],groupEdges[e*width+m],groupSlice[s*width+m],
        setTurns[set*width+m],left-1,face[subgroup[m]],depth+1)) return true;
    }
    return false;
  }

  function joinSubgroup(c: number, order: number, last: number) {
    const s = sliceFinalRank[order];
    const maximum = bound-split-tailLength-1;
    const cornerLower = cornerDistance[c*24+s];
    const half = start.paired ? groupHalfTurn[face[start.tail[0]]] : -1;
    const alternateCorner = half >= 0
      ? edgeRanks.inverse[groupCorners[edgeRanks.inverse[c]*width+half]]
      : 0;
    const alternateSlice = half >= 0
      ? sliceRanks.inverse[groupSlice[sliceRanks.inverse[s]*width+half]]
      : 0;
    const alternateLower = half >= 0 ? cornerDistance[alternateCorner*24+alternateSlice] : 255;
    if (Math.min(cornerLower,alternateLower) > maximum) return false;
    while (edgeDepth < split) {
      const sources = moves[path[edgeDepth]].ep;
      const from = edgeDepth++*12;
      for (let i = 0; i < 12; i++) edgesAtDepth[from+12+i] = edgesAtDepth[from+sources[i]];
    }
    const offset = 12*split;
    const e = permutationRank(edgesAtDepth,offset,8);
    const improved = trySubgroup(c,e,s,cornerLower,false);
    if (!start.paired || alternateLower >= bound-split-tailLength || (improved && first)) return improved;
    const alternateEdge = edgeRanks.inverse[groupEdges[edgeRanks.inverse[e]*width+half]];
    return trySubgroup(alternateCorner,alternateEdge,alternateSlice,alternateLower,true) || improved;

    function trySubgroup(c: number, e: number, s: number, cornerLower: number, alternate: boolean) {
      const set = edgeSetIndex[edgeRanks.sets[e]];
      const lower = Math.max(cornerLower,edgeDistance[e*24+s],mixedDistance[c*70+set]);
      for (let count = lower; count < bound-split-tailLength; count++) {
        if (!finish(c,e,s,set,count,last,split)) continue;
        const tail = start.tail.slice();
        if (alternate) tail[0] = inverse[tail[0]];
        const sequence: number[] = [];
        for (const m of [...path.subarray(0, split+count), ...tail]) {
          const last = sequence[sequence.length-1];
          if (face[last] === face[m]) {
            sequence.pop();
            const amount = (last%3+m%3+2)%4;
            if (amount) sequence.push(face[m]*3+amount-1);
          } else {
            sequence.push(m);
          }
        }
        const translated = sequence.map(m => start.view.from[m]);
        best = start.direction ? translated.reverse().map(m => inverse[m]) : translated;
        bound = best.length;
        if (bound <= 16) remaining = Math.min(remaining,125_000);
        else if (bound === 17) remaining = Math.min(remaining,800_000);
        return true;
      }
      return false;
    }
  }

  function reach(orbit: number, twist: number, frame: number, left: number, last: number,
    depth: number, corner: number, order: number): boolean {
    if (--remaining < 0 && !first) return false;
    if (left === 0) return joinSubgroup(corner, order, last);
    const maximum = bound-tailLength-depth-1+Number(start.paired);
    if (maximum <= 10) {
      const originalTwist = twistImage[twist*16+inverseFrame[frame]];
      if (cornerPattern[cornerPatternKey(corner,originalTwist)] > maximum) return false;
    }
    if (maximum <= projectionDepth && !projectedFits(depth,maximum)) return false;
    let options = allowedLocal[frame][last];
    if (left <= projectionDepth+1) options &= possibleTurns(orbit,twist,left);
    if (left === 1) options &= outsideMask;
    if (depth === 0 && rootMove >= 0) options &= 1 << moveBySymmetry[frame][rootMove];
    while (options && (first || remaining > 0) && split+tailLength < bound) {
      const m = 31-Math.clz32(options & -options);
      options &= options-1;
      const original = rawTurn[frame*18+m];
      if (edgeDepth > depth) edgeDepth = depth;
      if (otherDepth[0] > depth) otherDepth[0] = depth;
      if (otherDepth[1] > depth) otherDepth[1] = depth;
      path[depth] = original;
      const nextCorner = cornerTurns[corner*18+original];
      const nextOrder = sliceOrderTurns[order*18+original];
      let improved: boolean;
      if (left === 1) {
        remaining--;
        improved = joinSubgroup(nextCorner,nextOrder,face[original]);
      } else {
        const step = orbitTurns[orbit*18+m];
        const change = step & 15;
        improved = reach(step >>> 4,twistAfterTurn[twist*288+m*16+change],
          frameAfterTurn[change*16+frame],left-1,face[original],depth+1,nextCorner,nextOrder);
      }
      if (improved && first) return true;
    }
    return false;
  }

  function search(candidate: typeof start, depth: number, move = -1) {
    if (remaining <= 0 && !first) return;
    if (depth < 0 || depth+candidate.tail.length >= bound) return;
    if (candidate.lower < 0 ? depth <= projectionDepth : depth < candidate.lower) return;
    start = candidate;
    split = depth;
    rootMove = move;
    tailLength = start.tail.length;
    edgesAtDepth.set(start.cube.ep);
    edgeDepth = 0;
    otherRootReady = false;
    otherDepth.fill(0);
    reach(start.orbit,start.twist,start.frame,depth,6,0,start.corner,start.order);
  }

  // First project the tail by itself. Right multiplication by a fixed
  // input cube acts independently on each of its three raw coordinates.
  // This gives a cheap test for a tail before allocating its cubie state.
  let tailMaps: { twist: Uint16Array; flip: Uint16Array; slice: Uint16Array }[] | undefined;
  function searchTails(length: number, depth: number, budget: number) {
    if (bound < 18 || remaining <= 0) return;
    const stop = Math.max(0,remaining-budget);
    tailMaps ??= roots.map(({cube}) => ({
      twist: Uint16Array.from({length: twistCount}, (_, t) => {
        const values = orientationValues(t,8,3);
        return orientationRank(cube.cp.map((p,i) => (values[p]+cube.co[i])%3),3);
      }),
      flip: Uint16Array.from({length: flipCount}, (_, f) => {
        const values = orientationValues(f,12,2);
        return orientationRank(cube.ep.map((p,i) => values[p]^cube.eo[i]),2);
      }),
      slice: Uint16Array.from(masks, mask => maskIndex[cube.ep.reduce((after,p,i) =>
        after | ((mask >>> p & 1) << i),0)]),
    }));
    const maps = tailMaps;
    const tail = new Uint8Array(length);
    function extend(count: number, last: number, t: number, f: number, s: number) {
      if (remaining <= stop || bound < 18) return;
      if (count < length) {
        for (const m of count === 0 ? tailInitialTurns : allowed[last]) {
          tail[count] = m;
          extend(count+1,face[m],twistTurns[t*18+m],flipTurns[f*18+m],sliceTurns[s*18+m]);
        }
        return;
      }
      for (let i = 0; i < maps.length; i++) {
        const map = maps[i];
        const code = edgeOrbit[map.slice[s]*flipCount+map.flip[f]];
        const twist = twistImage[map.twist[t]*16+(code & 15)];
        const distance = projectedDistance((code >>> 4)*twistCount+twist);
        if (distance ? distance > depth+1 :
          depth <= projectionDepth || !possibleTurns(code >>> 4,twist,depth)) continue;
        search(buildStart(roots[i],Array.from(tail),true),depth);
      }
    }
    extend(0,6,0,0,0);
  }

  for (let depth = 0; depth <= 12 && best.length === 0; depth++) search(starts[0][0],depth);
  first = false;
  for (let total = 0; total <= 11 && total < bound && remaining > 0; total++) {
    for (const candidate of starts[0]) search(candidate,total);
    for (let length = 1; length < starts.length; length++) {
      const depth = total-2*length;
      if (depth < 5) continue;
      for (const candidate of starts[length]) search(candidate,depth);
    }
    if (bound <= 15) break;
  }
  const preferred = starts[0].map(candidate => {
    const front = candidate.direction ? inverse[best[best.length-1]] : best[0];
    const inView = candidate.view.from.indexOf(front);
    return [inView, ...moveIds.filter(m => m !== inView)];
  });
  for (let i = 0; i < 18 && remaining > 0; i++) {
    for (let j = 0; j < starts[0].length; j++) search(starts[0][j],12,preferred[j][i]);
  }
  for (let depth = 5; depth <= 8; depth++) searchTails(3,depth,1_000_000);
  for (let depth = 4; depth <= 7; depth++) searchTails(4,depth,750_000);
  searchTails(4,8,900_000);
  searchTails(5,7,1_200_000);
  for (let depth = 13; depth < bound && remaining > 0; depth++) {
    for (let length = 1; length < starts.length; length++) {
      for (const candidate of starts[length]) search(candidate,depth-1-2*length);
    }
    if (depth <= 13) searchTails(3,depth-4,1_500_000);
    for (const candidate of starts[0]) search(candidate,depth);
  }

  // Replace a long contiguous section when its permutation has a shorter
  // representation. The three subgroup distances bound this unrestricted DFS.
  let credits = bound <= 17 ? 80_000 : 240_000;
  const keys = new Uint32Array(3*path.length);
  let target = home;
  function replace(left: number, last: number, depth: number, corner: number, twist: number): boolean {
    if (--credits <= 0) return false;
    if (left === 0) {
      let result = target;
      for (let i = 0; i < depth; i++) result = turn(result,path[i]);
      return result === home;
    }
    const offset = 3*depth;
    for (const m of allowed[last]) {
      const nextCorner = cornerTurns[corner*18+m];
      const nextTwist = twistTurns[twist*18+m];
      if (cornerPattern[cornerPatternKey(nextCorner,nextTwist)] >= left) continue;
      let projectionOk = true;
      for (let axis = 0; axis < 3; axis++) {
        const k = offset+axis;
        const next = moveProjection(keys[k],intoView[axis][m]);
        if (left <= projectionDepth+1) {
          const distance = packedDistance(next);
          if (distance === 0 || distance > left) {
            projectionOk = false;
            break;
          }
        }
        keys[k+3] = next;
      }
      if (!projectionOk) continue;
      path[depth] = m;
      if (replace(left-1,face[m],depth+1,nextCorner,nextTwist)) return true;
    }
    return false;
  }
  for (let width = 2; width <= Math.min(14,best.length) && credits > 0; width++) {
    for (let i = 0; i+width <= best.length && credits > 0; i++) {
      target = best.slice(i,i+width).reduce(turn,home);
      for (let axis = 0; axis < 3; axis++) {
        keys[axis] = packedProjection(views[axis].decode(target));
      }
      const cube = readCube(target);
      if (!replace(width-1,6,0,permutationRank(cube.cp,0,8),orientationRank(cube.co,3))) continue;
      const shorter = Array.from(path.subarray(0,width-1)).reverse().map(m => inverse[m]);
      best.splice(i,width,...shorter);
      i = -1;
    }
  }
  if (!best.length || best.reduce(turn,state) !== home) throw new Error('Cube solution failed replay');
  return best;
}

const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(input).filter(name => /^i\d{3}$/.test(name)).sort()) {
  const state = readFileSync(join(input,id,'cube.txt'),'utf8').trim();
  const answer = solve(state).map(m => faces[face[m]]+['','2',"'"][m%3]);
  mkdirSync(join(output,id),{recursive:true});
  writeFileSync(join(output,id,'solution.txt'),answer.join(' ')+'\n');
}
