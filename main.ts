import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FACES = 'URFDLB';

const CORNER_FACELET: readonly number[][] = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET: readonly number[][] = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

interface CubieState {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

const BASIC: readonly CubieState[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];

  constructor(o?: CubieState) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone(): Cube {
    return new Cube(this);
  }

  cornerMultiply(m: CubieState): this {
    const cp = new Array<number>(8);
    const co = new Array<number>(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp;
    this.co = co;
    return this;
  }

  edgeMultiply(m: CubieState): this {
    const ep = new Array<number>(12);
    const eo = new Array<number>(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep;
    this.eo = eo;
    return this;
  }

  multiply(m: CubieState): this {
    return this.cornerMultiply(m).edgeMultiply(m);
  }

  invert(): Cube {
    const b = new Cube();
    for (let i = 0; i < 8; i++) {
      b.cp[this.cp[i]] = i;
      b.co[this.cp[i]] = (3 - this.co[i]) % 3;
    }
    for (let i = 0; i < 12; i++) {
      b.ep[this.ep[i]] = i;
      b.eo[this.ep[i]] = this.eo[i];
    }
    return b;
  }

  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  static fromFacelets(s: string): Cube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0) return null;
      c.cp[i] = j;
      c.co[i] = ori;
    }
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0) return null;
      c.ep[i] = j;
      c.eo[i] = o;
    }
    return c;
  }
}

const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

// 120-degree URF-DBL rotation: U->R->F->U, D->L->B->D
const S_URF = new Cube({
  cp: [0, 4, 5, 1, 3, 7, 6, 2],
  co: [0, 1, 0, 1, 1, 0, 1, 0],
  ep: [1, 8, 5, 9, 3, 11, 7, 10, 0, 4, 6, 2],
  eo: [1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1],
});
const S_URF_INV = S_URF.invert();
// Face mappings back to original frame:
// Axis 0: identity
// Axis 1 (S^-1 * C * S): map face f -> S_FACE_INV[f]
// Axis 2 (S * C * S^-1): map face f -> S_FACE[f]
const AXIS_FACE_MAP = [
  [0, 1, 2, 3, 4, 5],
  [2, 0, 1, 5, 3, 4],
  [1, 2, 0, 4, 5, 3],
];

// ---------------------------------------------------------------- coordinates

const Cnk = (n: number, k: number): number => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};
const factorial = (n: number): number => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
const rotateLeft = (a: number[], l: number, r: number): void => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
const rotateRight = (a: number[], l: number, r: number): void => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

function permutationIndex(corners: boolean, start: number, end: number, fromEnd = false) {
  const maxOur = end - start;
  const maxB = factorial(maxOur + 1);
  const maxAll = corners ? 7 : 11;
  const name = corners ? 'cp' : 'ep';
  const our = new Array<number>(maxOur + 1).fill(0);
  return {
    set(cube: Cube, index: number): Cube {
      for (let i = 0; i <= maxOur; i++) our[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = cube[name];
      for (let i = 0; i <= maxAll; i++) perm[i] = -1;
      for (let j = 1; j <= maxOur; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotateRight(our, 0, j);
          k--;
        }
      }
      let x = maxOur;
      if (fromEnd) {
        for (let j = 0; j <= maxAll; j++) {
          const c = Cnk(maxAll - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[maxOur - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = maxAll; j >= 0; j--) {
          const c = Cnk(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube: Cube): number {
      const perm = cube[name];
      for (let i = 0; i <= maxOur; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = maxAll; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(maxAll - j, x + 1);
            our[maxOur - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= maxAll; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += Cnk(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = maxOur; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotateLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

const COORD = {
  twist: {
    set(cube: Cube, twist: number): Cube {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const ori = twist % 3;
        twist = (twist / 3) | 0;
        cube.co[i] = ori;
        parity += ori;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube: Cube): number {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube: Cube, flip: number): Cube {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const ori = flip % 2;
        flip = (flip / 2) | 0;
        cube.eo[i] = ori;
        parity += ori;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube: Cube): number {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: permutationIndex(true, 0, 5),
  URtoUL: permutationIndex(false, 0, 2),
  UBtoDF: permutationIndex(false, 3, 5),
  URtoDF: permutationIndex(false, 0, 5),
  FRtoBR: permutationIndex(false, 8, 11, true),
};

const cornerParity = (cube: Cube): number => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s & 1;
};

// ---------------------------------------------------------------- tables

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRtoBR = 11880;
const N_SLICE1 = 495;
const N_SLICE2 = 24;
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;

const PARITY_FLIP = Uint8Array.from({ length: 18 }, (_, m) => (m % 3 !== 1 ? 1 : 0));
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out: number[] = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) {
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
    }
  }
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3)))
);
const MOVE_FACE = Int8Array.from({ length: 18 }, (_, m) => (m / 3) | 0);

let twistMove: Int16Array;
let flipMove: Int16Array;
let FRtoBRMove: Int16Array;
let sliceMove: Int16Array;
let URFtoDLFMove: Int16Array;
let URtoDFMove: Int16Array;
let URtoULMove: Int16Array;
let UBtoDFMove: Int16Array;
let mergeTable: Int16Array;

let sliceTwist: Uint8Array;
let sliceFlip: Uint8Array;
let twistFlip: Uint8Array;
let sliceURFtoDLFParity: Uint8Array;
let sliceURtoDFParity: Uint8Array;

function buildMoveTable(corners: boolean, coord: keyof typeof COORD, size: number): Int16Array {
  const table = new Int16Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    const base = i * 18;
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](BASIC[j]);
        table[base + j * 3 + k] = COORD[coord].get(cube);
      }
      cube[apply](BASIC[j]);
    }
  }
  return table;
}

function initTables(): void {
  twistMove = buildMoveTable(true, 'twist', N_TWIST);
  flipMove = buildMoveTable(false, 'flip', N_FLIP);
  FRtoBRMove = buildMoveTable(false, 'FRtoBR', N_FRtoBR);
  sliceMove = new Int16Array(N_SLICE1 * 18);
  for (let s = 0; s < N_SLICE1; s++) {
    const src = s * 24 * 18;
    const dst = s * 18;
    for (let m = 0; m < 18; m++) {
      sliceMove[dst + m] = (FRtoBRMove[src + m] / 24) | 0;
    }
  }
  URFtoDLFMove = buildMoveTable(true, 'URFtoDLF', N_URFtoDLF);
  URtoDFMove = buildMoveTable(false, 'URtoDF', N_URtoDF);
  URtoULMove = buildMoveTable(false, 'URtoUL', N_URtoUL);
  UBtoDFMove = buildMoveTable(false, 'UBtoDF', N_UBtoDF);

  mergeTable = new Int16Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let ok = true;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            ok = false;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      mergeTable[x * 336 + y] = ok ? COORD.URtoDF.get(b) : -1;
    }
  }

  // Inline BFS for each pruning table (avoids closure overhead over ~150M transitions)
  const queue = new Int32Array(N_TWIST * N_FLIP);

  // 1. sliceTwist
  {
    const size = N_SLICE1 * N_TWIST;
    sliceTwist = new Uint8Array(size).fill(255);
    sliceTwist[0] = 0;
    let head = 0, tail = 1;
    queue[0] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = sliceTwist[cur] + 1;
      const slice = cur % N_SLICE1;
      const twist = (cur / N_SLICE1) | 0;
      const tBase = twist * 18;
      const sBase = slice * 18;
      for (let m = 0; m < 18; m++) {
        const nxt = twistMove[tBase + m] * N_SLICE1 + sliceMove[sBase + m];
        if (sliceTwist[nxt] === 255) {
          sliceTwist[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }

  // 2. sliceFlip
  {
    const size = N_SLICE1 * N_FLIP;
    sliceFlip = new Uint8Array(size).fill(255);
    sliceFlip[0] = 0;
    let head = 0, tail = 1;
    queue[0] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = sliceFlip[cur] + 1;
      const slice = cur % N_SLICE1;
      const flip = (cur / N_SLICE1) | 0;
      const fBase = flip * 18;
      const sBase = slice * 18;
      for (let m = 0; m < 18; m++) {
        const nxt = flipMove[fBase + m] * N_SLICE1 + sliceMove[sBase + m];
        if (sliceFlip[nxt] === 255) {
          sliceFlip[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }

  // 3. twistFlip
  {
    const size = N_TWIST * N_FLIP;
    twistFlip = new Uint8Array(size).fill(255);
    twistFlip[0] = 0;
    let head = 0, tail = 1;
    queue[0] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = twistFlip[cur] + 1;
      const flip = cur & 2047;
      const twist = cur >>> 11;
      const tBase = twist * 18;
      const fBase = flip * 18;
      for (let m = 0; m < 18; m++) {
        const nxt = (twistMove[tBase + m] << 11) | flipMove[fBase + m];
        if (twistFlip[nxt] === 255) {
          twistFlip[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }

  // 4. sliceURFtoDLFParity
  {
    const size = N_SLICE2 * N_URFtoDLF * 2;
    sliceURFtoDLFParity = new Uint8Array(size).fill(255);
    sliceURFtoDLFParity[0] = 0;
    let head = 0, tail = 1;
    queue[0] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = sliceURFtoDLFParity[cur] + 1;
      const parity = cur & 1;
      const t = cur >>> 1;
      const slice = t % N_SLICE2;
      const c = (t / N_SLICE2) | 0;
      const cBase = c * 18;
      const sBase = slice * 18;
      for (let k = 0; k < 10; k++) {
        const m = MOVES2[k];
        const nxt = ((URFtoDLFMove[cBase + m] * N_SLICE2 + FRtoBRMove[sBase + m]) << 1) | (parity ^ PARITY_FLIP[m]);
        if (sliceURFtoDLFParity[nxt] === 255) {
          sliceURFtoDLFParity[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }

  // 5. sliceURtoDFParity
  {
    const size = N_SLICE2 * N_URtoDF * 2;
    sliceURtoDFParity = new Uint8Array(size).fill(255);
    sliceURtoDFParity[0] = 0;
    let head = 0, tail = 1;
    queue[0] = 0;
    while (head < tail) {
      const cur = queue[head++];
      const d = sliceURtoDFParity[cur] + 1;
      const parity = cur & 1;
      const t = cur >>> 1;
      const slice = t % N_SLICE2;
      const c = (t / N_SLICE2) | 0;
      const cBase = c * 18;
      const sBase = slice * 18;
      for (let k = 0; k < 10; k++) {
        const m = MOVES2[k];
        const nxt = ((URtoDFMove[cBase + m] * N_SLICE2 + FRtoBRMove[sBase + m]) << 1) | (parity ^ PARITY_FLIP[m]);
        if (sliceURtoDFParity[nxt] === 255) {
          sliceURtoDFParity[nxt] = d;
          queue[tail++] = nxt;
        }
      }
    }
  }
}

// ---------------------------------------------------------------- 6-view solver

interface ViewState {
  axis: number;
  inv: boolean;
  flip0: number;
  twist0: number;
  slice0: number;
  frtobr0: number;
  parity0: number;
  urftodlf0: number;
  urtoul0: number;
  ubtodf0: number;
  spent: number;
  exhausted: boolean;
}

function makeViewState(cube: Cube, axis: number, inv: boolean): ViewState {
  const frtobr0 = COORD.FRtoBR.get(cube);
  return {
    axis,
    inv,
    flip0: COORD.flip.get(cube),
    twist0: COORD.twist.get(cube),
    slice0: (frtobr0 / 24) | 0,
    frtobr0,
    parity0: cornerParity(cube),
    urftodlf0: COORD.URFtoDLF.get(cube),
    urtoul0: COORD.URtoUL.get(cube),
    ubtodf0: COORD.UBtoDF.get(cube),
    spent: 0,
    exhausted: false,
  };
}

function mapSolution(moves: number[], len: number, axis: number, inv: boolean): number[] {
  const faceMap = AXIS_FACE_MAP[axis];
  const out = new Array<number>(len);
  if (!inv) {
    for (let i = 0; i < len; i++) {
      const m = moves[i];
      out[i] = faceMap[MOVE_FACE[m]] * 3 + (m % 3);
    }
  } else {
    for (let i = 0; i < len; i++) {
      const m = moves[len - 1 - i];
      out[i] = faceMap[MOVE_FACE[m]] * 3 + (2 - (m % 3));
    }
  }
  return out;
}

const NODES_PER_VIEW = 300_000; // internal nodes (togo >= 2) per view
const NODES_PER_VIEW_HARD = 600_000; // extra budget when bestLen >= 20
const MAX_PHASE2_NODES_FIRST = 15_000;
const MAX_PHASE2_NODES = 4_000;

function solveCube(cube: Cube): number[] {
  if (cube.isSolved()) return [];

  // Build the 6 views: 3 axes x {forward, inverse}
  const c0 = cube.clone();
  const c1 = S_URF_INV.clone().multiply(c0).multiply(S_URF);
  const c2 = S_URF.clone().multiply(c0).multiply(S_URF_INV);
  const views: ViewState[] = [
    makeViewState(c0, 0, false),
    makeViewState(c0.invert(), 0, true),
    makeViewState(c1, 1, false),
    makeViewState(c1.invert(), 1, true),
    makeViewState(c2, 2, false),
    makeViewState(c2.invert(), 2, true),
  ];

  const path = new Int8Array(64);
  let bestMoves: number[] = [];
  let bestLen = 23;

  let curView!: ViewState;
  let curSpent = 0;
  let curLimit = NODES_PER_VIEW;
  let p2Nodes = 0;
  let p2Limit = MAX_PHASE2_NODES_FIRST;
  let currentD1 = 0;

  function phase2(depth: number, togo: number, urtodf: number, urftodlf: number, frtobr: number, parity: number, last: number): boolean {
    if (++p2Nodes > p2Limit) return false;
    if (++curSpent > curLimit) {
      curView.exhausted = true;
      return false;
    }
    const next = NEXT2[last];
    const uBase = urtodf * 18;
    const cBase = urftodlf * 18;
    const sBase = frtobr * 18;
    if (togo === 1) {
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        if (URtoDFMove[uBase + m] === 0 && URFtoDLFMove[cBase + m] === 0 && FRtoBRMove[sBase + m] === 0) {
          path[depth] = m;
          return true;
        }
      }
      return false;
    }
    const togo1 = togo - 1;
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      const nu = URtoDFMove[uBase + m];
      const ns = FRtoBRMove[sBase + m];
      const np = parity ^ PARITY_FLIP[m];
      if (sliceURtoDFParity[((nu * N_SLICE2 + ns) << 1) | np] > togo1) continue;
      const nc = URFtoDLFMove[cBase + m];
      if (sliceURFtoDLFParity[((nc * N_SLICE2 + ns) << 1) | np] > togo1) continue;
      path[depth] = m;
      if (phase2(depth + 1, togo1, nu, nc, ns, np, MOVE_FACE[m])) {
        return true;
      }
      if (curView.exhausted || p2Nodes > p2Limit) return false;
    }
    return false;
  }

  function startPhase2(d1: number): void {
    let urftodlf = curView.urftodlf0;
    let frtobr = curView.frtobr0;
    let parity = curView.parity0;
    let urtoul = curView.urtoul0;
    let ubtodf = curView.ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = URFtoDLFMove[urftodlf * 18 + m];
      frtobr = FRtoBRMove[frtobr * 18 + m];
      parity ^= PARITY_FLIP[m];
      urtoul = URtoULMove[urtoul * 18 + m];
      ubtodf = UBtoDFMove[ubtodf * 18 + m];
    }
    const urtodf = mergeTable[urtoul * 336 + ubtodf];
    const d2a = sliceURtoDFParity[((urtodf * N_SLICE2 + frtobr) << 1) | parity];
    const d2b = sliceURFtoDLFParity[((urftodlf * N_SLICE2 + frtobr) << 1) | parity];
    const d2min = d2a > d2b ? d2a : d2b;
    if (d1 + d2min >= bestLen) return;
    if (d2min === 0) {
      if (urtodf === 0 && urftodlf === 0 && frtobr === 0) {
        bestLen = d1;
        bestMoves = mapSolution(path as unknown as number[], bestLen, curView.axis, curView.inv);
      }
      return;
    }
    const maxD2 = bestLen < 23 ? Math.min(bestLen - 1 - d1, 11) : bestLen - 1 - d1;
    if (d2min > maxD2) return;
    p2Nodes = 0;
    p2Limit = bestLen < 23 ? MAX_PHASE2_NODES : MAX_PHASE2_NODES_FIRST;
    const last = d1 === 0 ? 6 : MOVE_FACE[path[d1 - 1]];
    for (let d2 = d2min; d2 <= maxD2; d2++) {
      if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
        bestLen = d1 + d2;
        bestMoves = mapSolution(path as unknown as number[], bestLen, curView.axis, curView.inv);
        return;
      }
      if (curView.exhausted || p2Nodes > p2Limit) return;
    }
  }

  function phase1(depth: number, togo: number, flip: number, twist: number, slice: number, last: number): void {
    if (++curSpent > curLimit) {
      curView.exhausted = true;
      return;
    }
    const next = NEXT1[last];
    const fBase = flip * 18;
    const tBase = twist * 18;
    const sBase = slice * 18;
    if (togo === 1) {
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        if (!IN_MOVES2[m] && flipMove[fBase + m] === 0 && twistMove[tBase + m] === 0 && sliceMove[sBase + m] === 0) {
          path[depth] = m;
          startPhase2(depth + 1);
          if (curView.exhausted || currentD1 >= bestLen) return;
        }
      }
      return;
    }
    const togo1 = togo - 1;
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      const nf = flipMove[fBase + m];
      const ns = sliceMove[sBase + m];
      if (sliceFlip[nf * N_SLICE1 + ns] > togo1) continue;
      const nt = twistMove[tBase + m];
      if (sliceTwist[nt * N_SLICE1 + ns] > togo1) continue;
      if (twistFlip[(nt << 11) | nf] > togo1) continue;
      path[depth] = m;
      if (togo1 === 1) {
        const next2 = NEXT1[MOVE_FACE[m]];
        const fB2 = nf * 18;
        const tB2 = nt * 18;
        const sB2 = ns * 18;
        for (let k2 = 0; k2 < next2.length; k2++) {
          const m2 = next2[k2];
          if (!IN_MOVES2[m2] && flipMove[fB2 + m2] === 0 && twistMove[tB2 + m2] === 0 && sliceMove[sB2 + m2] === 0) {
            path[depth + 1] = m2;
            startPhase2(depth + 2);
            if (curView.exhausted || currentD1 >= bestLen) return;
          }
        }
      } else {
        phase1(depth + 1, togo1, nf, nt, ns, MOVE_FACE[m]);
        if (curView.exhausted || currentD1 >= bestLen) return;
      }
    }
  }

  // Check d1 = 0 separately
  for (let v = 0; v < 6; v++) {
    if (bestLen <= 14) break;
    curView = views[v];
    if (curView.flip0 === 0 && curView.twist0 === 0 && curView.slice0 === 0) {
      startPhase2(0);
    }
  }

  for (let d1 = 1; d1 < bestLen && bestLen > 14; d1++) {
    currentD1 = d1;
    let anyActive = false;
    for (let v = 0; v < 6; v++) {
      if (d1 >= bestLen || bestLen <= 14) break;
      curView = views[v];
      if (curView.exhausted) continue;
      const d1min = Math.max(
        sliceFlip[curView.flip0 * N_SLICE1 + curView.slice0],
        sliceTwist[curView.twist0 * N_SLICE1 + curView.slice0],
        twistFlip[(curView.twist0 << 11) | curView.flip0]
      );
      if (d1min > d1) {
        anyActive = true;
        continue;
      }
      anyActive = true;
      curLimit = bestLen >= 20 ? NODES_PER_VIEW_HARD : NODES_PER_VIEW;
      curSpent = curView.spent;
      phase1(0, d1, curView.flip0, curView.twist0, curView.slice0, 6);
      curView.spent = curSpent;
    }
    if (!anyActive) break;
  }

  return bestMoves;
}

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
