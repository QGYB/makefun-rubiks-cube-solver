import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const faces = 'URFDLB';
type Vector = [number, number, number];
type Cube = { cp: number[]; co: number[]; ep: number[]; eo: number[] };
const normals: Vector[] = [[0,1,0], [1,0,0], [0,0,1], [0,-1,0], [-1,0,0], [0,0,-1]];
const right: Vector[] = [[1,0,0], [0,0,-1], [1,0,0], [1,0,0], [0,0,1], [-1,0,0]];
const down: Vector[] = [[0,0,1], [0,-1,0], [0,-1,0], [0,0,-1], [0,-1,0], [0,-1,0]];
const dot = (a: Vector, b: Vector) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const cross = (a: Vector, b: Vector): Vector =>
  [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const stickers = normals.flatMap((normal, f) => range(9).map(i => ({
  normal,
  position: normal.map((v, axis) => v + (i%3-1)*right[f][axis] + (Math.floor(i/3)-1)*down[f][axis]) as Vector,
})));
const stickerIndex = (position: Vector, normal: Vector) => {
  const f = normals.findIndex(n => dot(n, normal) === 1);
  return f*9 + (dot(position, down[f])+1)*3 + dot(position, right[f])+1;
};
const solved = Array.from(faces, f => f.repeat(9)).join('');
const cornerNames = ['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const edgeNames = ['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
function pieceStickers(names: string[]) {
  return names.map(name => {
    const sides = Array.from(name, f => normals[faces.indexOf(f)]);
    const position = sides.reduce<Vector>((p, n) => [p[0]+n[0], p[1]+n[1], p[2]+n[2]], [0,0,0]);
    return sides.map(n => stickerIndex(position, n));
  });
}
const corners = pieceStickers(cornerNames);
const edges = pieceStickers(edgeNames);
function decode(s: string): Cube {
  if (!/^[URFDLB]{54}$/.test(s) || normals.some((_, f) => s[f*9+4] !== faces[f])) {
    throw new Error('Invalid facelets');
  }
  function pieces(slots: number[][], names: string[]) {
    const permutation: number[] = [];
    const orientation: number[] = [];
    for (const slot of slots) {
      const colors = slot.map(i => s[i]).join('');
      const piece = names.findIndex(name => (name + name).includes(colors));
      if (piece < 0 || permutation.includes(piece)) throw new Error('Invalid cubie');
      permutation.push(piece);
      orientation.push((slot.length - (names[piece] + names[piece]).indexOf(colors)) % slot.length);
    }
    return [permutation, orientation];
  }
  const [cp, co] = pieces(corners, cornerNames);
  const [ep, eo] = pieces(edges, edgeNames);
  return { cp, co, ep, eo };
}
function permuteFacelets(s: string, destinations: number[]) {
  const out = new Array<string>(54);
  for (let i = 0; i < 54; i++) out[destinations[i]] = s[i];
  return out.join('');
}
// Build the clockwise facelet permutations directly from the cube geometry.
const faceTurns = normals.flatMap(axis => {
  function quarter(v: Vector): Vector {
    const tangent = cross(v, axis);
    const projection = dot(v, axis);
    return [tangent[0]+projection*axis[0], tangent[1]+projection*axis[1], tangent[2]+projection*axis[2]];
  }
  const one = stickers.map(({ position, normal }, i) => dot(position, axis) === 1
    ? stickerIndex(quarter(position), quarter(normal)) : i);
  return [one, one.map(i => one[i]), one.map(i => one[one[i]])];
});
const moves = faceTurns.map(destinations => decode(permuteFacelets(solved, destinations)));
const phase2 = [0,1,2,4,7,9,10,11,13,16];
const faceOf = range(18).map(i => Math.floor(i/3));
const inverseMove = (m: number) => m + 2 - 2*(m%3);
const popcount = new Uint8Array(256);
for (let i = 1; i < 256; i++) popcount[i] = popcount[i>>1] + (i&1);
function permRank(p: ArrayLike<number>, n: number, offset = 0) {
  let rank = 0;
  let remaining = (1<<n)-1;
  for (let i = 0; i < n-1; i++) {
    const bit = 1<<(p[i+offset]-offset);
    rank = rank*(n-i) + popcount[remaining&(bit-1)];
    remaining ^= bit;
  }
  return rank;
}
function permutation(rank: number, n: number) {
  const digits = range(n).map(() => 0);
  for (let i = n-2; i >= 0; i--) {
    digits[i] = rank % (n-i);
    rank = Math.floor(rank/(n-i));
  }
  const available = range(n);
  return digits.map(d => available.splice(d, 1)[0]);
}
function orientationRank(o: number[], base: number) {
  let rank = 0;
  for (let i = 0; i < o.length-1; i++) rank = rank*base + o[i];
  return rank;
}
function orientation(rank: number, n: number, base: number) {
  const o = new Array<number>(n);
  let sum = 0;
  for (let i = n-2; i >= 0; i--) {
    o[i] = rank%base;
    sum += o[i];
    rank = Math.floor(rank/base);
  }
  o[n-1] = (base-sum%base)%base;
  return o;
}
const sliceMasks = [0xf00];
for (let a = 0; a < 12; a++) for (let b = a+1; b < 12; b++) {
  for (let c = b+1; c < 12; c++) for (let d = c+1; d < 12; d++) {
    const mask = (1<<a)|(1<<b)|(1<<c)|(1<<d);
    if (mask !== 0xf00) sliceMasks.push(mask);
  }
}
const sliceRanks = new Uint16Array(4096);
sliceMasks.forEach((mask, i) => { sliceRanks[mask] = i; });
function sliceRank(ep: number[]) {
  let mask = 0;
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) mask |= 1<<i;
  return sliceRanks[mask];
}
function transitions<T>(size: number, allowed: number[], decodeRank: (i: number) => T,
  nextRank: (state: T, move: Cube) => number) {
  const table = new Uint16Array(size*allowed.length);
  for (let i = 0; i < size; i++) {
    const state = decodeRank(i);
    for (let j = 0; j < allowed.length; j++) {
      table[i*allowed.length+j] = nextRank(state, moves[allowed[j]]);
    }
  }
  return table;
}
// Reverse breadth-first search gives exact distances in each projected move graph.
function distances(a: Uint16Array, b: Uint16Array, width: number) {
  const bSize = b.length/width;
  const size = a.length/width*bSize;
  const depths = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  let end = 1;
  depths[0] = 0;
  for (let head = 0; head < end; head++) {
    const index = queue[head];
    const rowA = Math.floor(index/bSize)*width;
    const rowB = (index%bSize)*width;
    const depth = depths[index]+1;
    for (let m = 0; m < width; m++) {
      const next = a[rowA+m]*bSize+b[rowB+m];
      if (depths[next] === 255) {
        depths[next] = depth;
        queue[end++] = next;
      }
    }
  }
  return depths;
}
const allMoves = range(18);
const twist = transitions(2187, allMoves, i => orientation(i,8,3),
  (o,m) => orientationRank(m.cp.map((p,i) => (o[p]+m.co[i])%3),3));
const flip = transitions(2048, allMoves, i => orientation(i,12,2),
  (o,m) => orientationRank(m.ep.map((p,i) => o[p]^m.eo[i]),2));
const slice = transitions(495, allMoves, i => sliceMasks[i], (mask,m) => {
  let next = 0;
  for (let i = 0; i < 12; i++) next |= ((mask>>m.ep[i])&1)<<i;
  return sliceRanks[next];
});
const cpMove = transitions(40320, phase2, i => permutation(i,8),
  (p,m) => permRank(m.cp.map(from => p[from]),8));
const udMove = transitions(40320, phase2, i => permutation(i,8),
  (p,m) => permRank(m.ep.slice(0,8).map(from => p[from]),8));
const spMove = transitions(24, phase2, i => permutation(i,4),
  (p,m) => permRank(m.ep.slice(8).map(from => p[from-8]),4));
const twistSlice = distances(twist,slice,18);
const flipSlice = distances(flip,slice,18);
const twistFlip = distances(twist,flip,18);
const cpSp = distances(cpMove,spMove,10);
const udSp = distances(udMove,spMove,10);

function invertCube(cube: Cube): Cube {
  const result: Cube = { cp: [], co: [], ep: [], eo: [] };
  cube.cp.forEach((p,i) => { result.cp[p] = i; result.co[p] = (3-cube.co[i])%3; });
  cube.ep.forEach((p,i) => { result.ep[p] = i; result.eo[p] = cube.eo[i]; });
  return result;
}
function prependTurn(cube: Cube, m: number): Cube {
  const turn = moves[m];
  return {
    cp: cube.cp.map(p => turn.cp[p]),
    co: cube.cp.map((p,i) => (turn.co[p]+cube.co[i])%3),
    ep: cube.ep.map(p => turn.ep[p]),
    eo: cube.ep.map((p,i) => turn.eo[p]^cube.eo[i]),
  };
}
const frames = [
  (v: Vector): Vector => v,
  (v: Vector): Vector => [-v[1],v[0],v[2]],
  (v: Vector): Vector => [v[0],v[2],-v[1]],
].map(rotate => {
  const side = normals.map(n => normals.findIndex(other => dot(other,rotate(n)) === 1));
  return {
    destinations: stickers.map(s => stickerIndex(rotate(s.position),rotate(s.normal))),
    colors: side.map(i => faces[i]),
    unrotate: allMoves.map(m => side.indexOf(faceOf[m])*3+m%3),
  };
});
const allowed1 = range(7).map(last => allMoves.filter(m => last === 6 ||
  (faceOf[m] !== last && faceOf[m] !== last-3)));
const allowed2 = range(7).map(last => range(10).filter(i => allowed1[last].includes(phase2[i])));
// Exact phase-one suffixes save a full move scan near each leaf.
const shortSuffixes = [1,2,3,4].map(length => {
  const index = new Map<number, number[][]>();
  function add(path: number[], last: number) {
    if (path.length < length) {
      for (const m of allowed1[last]) add([...path,m],faceOf[m]);
      return;
    }
    if (phase2.includes(path[length-1])) return;
    let t = 0, f = 0, s = 0;
    for (let i = length-1; i >= 0; i--) {
      const m = inverseMove(path[i]);
      t = twist[t*18+m];
      f = flip[f*18+m];
      s = slice[s*18+m];
    }
    const key = (t*2048+f)*495+s;
    const existing = index.get(key);
    if (existing) existing.push(path);
    else index.set(key,[path]);
  }
  add([],6);
  return index;
});
const NODE_BUDGET = 4_000_000;
function lower1(t: number, f: number, s: number) {
  return Math.max(twistSlice[t*495+s],flipSlice[f*495+s],twistFlip[t*2048+f]);
}

function solve(input: string) {
  let best: number[] | undefined;
  let bestLength = 31;
  const path = new Int8Array(32);
  const scratch = range(32).map(() => ({ cp: new Uint8Array(8), ep: new Uint8Array(12) }));
  let nodes = 0;
  let limit = NODE_BUDGET;
  let firstLength = 0;
  let root: Cube;
  let frame: typeof frames[number];
  let inverse = false;
  let tail = -1;
  let tailFace = -1;

  function search2(c: number, u: number, s: number, left: number, at: number, last: number): boolean {
    if (nodes >= limit) return false;
    nodes++;
    if (left === 0) return (c|u|s) === 0 && last !== tailFace;
    const allowed = allowed2[last];
    for (let i = 0; i < allowed.length; i++) {
      const m = allowed[i];
      const nc = cpMove[c*10+m], nu = udMove[u*10+m], ns = spMove[s*10+m];
      if (cpSp[nc*24+ns] >= left || udSp[nu*24+ns] >= left) continue;
      path[at] = phase2[m];
      if (search2(nc,nu,ns,left-1,at+1,faceOf[phase2[m]])) return true;
      if (nodes >= limit) break;
    }
    return false;
  }
  function finish(last: number) {
    let cp: ArrayLike<number> = root.cp;
    let ep: ArrayLike<number> = root.ep;
    for (let i = 0; i < firstLength; i++) {
      const move = moves[path[i]];
      const next = scratch[i];
      for (let j = 0; j < 8; j++) next.cp[j] = cp[move.cp[j]];
      for (let j = 0; j < 12; j++) next.ep[j] = ep[move.ep[j]];
      cp = next.cp;
      ep = next.ep;
    }
    const c = permRank(cp,8), u = permRank(ep,8), s = permRank(ep,4,8);
    const lower = Math.max(cpSp[c*24+s],udSp[u*24+s]);
    const extra = +(tail >= 0);
    for (let depth = lower; depth <= 18 && depth+firstLength+extra < bestLength; depth++) {
      if (search2(c,u,s,depth,firstLength,last)) {
        if (extra) path[firstLength+depth] = tail;
        bestLength = firstLength+depth+extra;
        best = Array.from(path.subarray(0,bestLength),m => frame.unrotate[m]);
        if (inverse) best = best.reverse().map(inverseMove);
        return;
      }
      if (nodes >= limit) return;
    }
  }
  function search1(t: number, f: number, s: number, left: number, at: number, last: number): void {
    if (nodes >= limit || firstLength >= bestLength) return;
    nodes++;
    if (left === 0) {
      finish(last);
      return;
    }
    if (left <= shortSuffixes.length) {
      const suffixes = shortSuffixes[left-1].get((t*2048+f)*495+s);
      if (suffixes) for (const suffix of suffixes) {
        const face = faceOf[suffix[0]];
        if (last !== 6 && (face === last || face === last-3)) continue;
        nodes++;
        path.set(suffix,at);
        finish(faceOf[suffix[left-1]]);
        if (nodes >= limit || firstLength >= bestLength) break;
      }
      return;
    }
    const allowed = allowed1[last];
    for (let i = 0; i < allowed.length; i++) {
      const m = allowed[i];
      const nt = twist[t*18+m], nf = flip[f*18+m], ns = slice[s*18+m];
      if (twistSlice[nt*495+ns] >= left || flipSlice[nf*495+ns] >= left ||
          twistFlip[nt*2048+nf] >= left) continue;
      path[at] = m;
      search1(nt,nf,ns,left-1,at+1,faceOf[m]);
      if (nodes >= limit || firstLength >= bestLength) return;
    }
  }
  function probeOf(root: Cube, frame: typeof frames[number], inverse: boolean, tail: number) {
    const t = orientationRank(root.co,3), f = orientationRank(root.eo,2), s = sliceRank(root.ep);
    return { frame, root, inverse, tail, t, f, s, lower: lower1(t,f,s) };
  }
  const probes = frames.flatMap(frame => {
    const rotated = permuteFacelets(input,frame.destinations);
    const cube = decode(Array.from(rotated,c => frame.colors[faces.indexOf(c)]).join(''));
    return [probeOf(cube,frame,false,-1),probeOf(invertCube(cube),frame,true,-1)];
  });
  function deepen(candidates: typeof probes, ceiling: number, allowance: number) {
    for (firstLength = Math.min(...candidates.map(p => p.lower));
      firstLength < bestLength && nodes < ceiling; firstLength++) {
      for (const probe of candidates) {
        if (nodes >= ceiling) break;
        if (firstLength < probe.lower || firstLength + +(probe.tail >= 0) >= bestLength) continue;
        ({ frame, root, inverse, tail } = probe);
        tailFace = tail < 0 ? -1 : faceOf[tail];
        limit = Math.min(ceiling,nodes+allowance);
        search1(probe.t,probe.f,probe.s,firstLength,0,6);
      }
    }
  }
  deepen(probes, NODE_BUDGET*3/4, NODE_BUDGET/8);
  // A turn prepended to the cube becomes a final turn after solving the shifted position.
  const shifted = probes.flatMap(p => allMoves.filter(m => !phase2.includes(m))
    .map(m => probeOf(prependTurn(p.root,m),p.frame,p.inverse,m)));
  deepen(best ? shifted : [...probes,...shifted], NODE_BUDGET, NODE_BUDGET/40);
  if (!best) throw new Error('Search budget exhausted without a solution');
  let replay = input;
  for (const m of best) replay = permuteFacelets(replay,faceTurns[m]);
  if (replay !== solved) throw new Error('Solution replay failed');
  return best.map(m => faces[faceOf[m]]+['','2',"'"][m%3]).join(' ');
}

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
for (const id of readdirSync(inputDir).filter(id => /^i\d{3}$/.test(id)).sort()) {
  const answer = solve(readFileSync(join(inputDir,id,'cube.txt'),'utf8').trim());
  mkdirSync(join(outputDir,id), { recursive: true });
  writeFileSync(join(outputDir,id,'solution.txt'),answer+'\n');
}
