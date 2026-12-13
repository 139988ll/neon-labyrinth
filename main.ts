/**
 * Neon Labyrinth — typed core logic.
 *
 * This is the TypeScript source of the game's deterministic core:
 * seeded RNG, three maze-generation algorithms, BFS analysis,
 * level scaling and scoring. The playable build ships as a single
 * offline `index.html` (inline JS port of this core + canvas UI),
 * so the game runs by double-clicking the file with no build step.
 */

// ---------------------------------------------------------------- RNG

/** FNV-1a 32-bit hash of a seed string. */
export function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small, fast, deterministic PRNG. Returns [0, 1). */
export function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private next: () => number;
  constructor(seed: string) {
    this.next = mulberry32(hashSeed(seed));
  }
  float(): number {
    return this.next();
  }
  range(a: number, b: number): number {
    return a + this.next() * (b - a);
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)];
  }
  shuffle<T>(arr: T[]): T[] {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

// ---------------------------------------------------------------- Maze

/** Wall bitmask bits. */
export const Wall = { N: 1, E: 2, S: 4, W: 8 } as const;

export interface Direction {
  dx: number;
  dy: number;
  bit: number;
  opp: number;
  name: "N" | "E" | "S" | "W";
}

export const DIRS: readonly Direction[] = [
  { dx: 0, dy: -1, bit: Wall.N, opp: Wall.S, name: "N" },
  { dx: 1, dy: 0, bit: Wall.E, opp: Wall.W, name: "E" },
  { dx: 0, dy: 1, bit: Wall.S, opp: Wall.N, name: "S" },
  { dx: -1, dy: 0, bit: Wall.W, opp: Wall.E, name: "W" },
];

export interface Maze {
  cols: number;
  rows: number;
  /** One wall bitmask per cell, row-major. */
  walls: Uint8Array;
}

export type MazeAlgorithm =
  | "Recursive Backtracker"
  | "Randomized Prim"
  | "Randomized Kruskal";

export const ALGORITHMS: readonly MazeAlgorithm[] = [
  "Recursive Backtracker",
  "Randomized Prim",
  "Randomized Kruskal",
];

const blankMaze = (cols: number, rows: number): Maze => ({
  cols,
  rows,
  walls: new Uint8Array(cols * rows).fill(15),
});
export const cellIndex = (m: Maze, x: number, y: number): number =>
  y * m.cols + x;
export const inBounds = (m: Maze, x: number, y: number): boolean =>
  x >= 0 && y >= 0 && x < m.cols && y < m.rows;

function carve(m: Maze, x: number, y: number, d: Direction): void {
  m.walls[cellIndex(m, x, y)] &= ~d.bit;
  m.walls[cellIndex(m, x + d.dx, y + d.dy)] &= ~d.opp;
}

/** Depth-first carving: long winding corridors, few branches. */
export function genBacktracker(cols: number, rows: number, rng: Rng): Maze {
  const m = blankMaze(cols, rows);
  const seen = new Uint8Array(cols * rows);
  const stack: Array<[number, number]> = [[0, 0]];
  seen[0] = 1;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = DIRS.filter(
      (d) => inBounds(m, x + d.dx, y + d.dy) && !seen[cellIndex(m, x + d.dx, y + d.dy)],
    );
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const d = rng.pick(opts);
    carve(m, x, y, d);
    seen[cellIndex(m, x + d.dx, y + d.dy)] = 1;
    stack.push([x + d.dx, y + d.dy]);
  }
  return m;
}

/** Randomized Prim: many short branches, bushy maze. */
export function genPrim(cols: number, rows: number, rng: Rng): Maze {
  const m = blankMaze(cols, rows);
  const seen = new Uint8Array(cols * rows);
  const frontier: Array<[number, number, Direction]> = [];
  seen[0] = 1;
  const addFrontier = (x: number, y: number): void => {
    for (const d of DIRS) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (inBounds(m, nx, ny) && !seen[cellIndex(m, nx, ny)]) {
        frontier.push([x, y, d]);
      }
    }
  };
  addFrontier(0, 0);
  while (frontier.length) {
    const i = Math.floor(rng.float() * frontier.length);
    const [x, y, d] = frontier.splice(i, 1)[0];
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (seen[cellIndex(m, nx, ny)]) continue;
    carve(m, x, y, d);
    seen[cellIndex(m, nx, ny)] = 1;
    addFrontier(nx, ny);
  }
  return m;
}

/** Randomized Kruskal: uniform texture via union-find. */
export function genKruskal(cols: number, rows: number, rng: Rng): Maze {
  const m = blankMaze(cols, rows);
  const parent = Array.from({ length: cols * rows }, (_, i) => i);
  const find = (a: number): number => {
    while (parent[a] !== a) {
      parent[a] = parent[parent[a]];
      a = parent[a];
    }
    return a;
  };
  const edges: Array<[number, number, Direction]> = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      for (const d of [DIRS[1], DIRS[2]]) {
        if (inBounds(m, x + d.dx, y + d.dy)) edges.push([x, y, d]);
      }
    }
  }
  rng.shuffle(edges);
  for (const [x, y, d] of edges) {
    const a = find(cellIndex(m, x, y));
    const b = find(cellIndex(m, x + d.dx, y + d.dy));
    if (a !== b) {
      parent[a] = b;
      carve(m, x, y, d);
    }
  }
  return m;
}

export const GENERATORS: ReadonlyArray<
  (cols: number, rows: number, rng: Rng) => Maze
> = [genBacktracker, genPrim, genKruskal];

/**
 * Braiding: knock out a few extra walls so the perfect maze gains
 * loops — important so the player can dodge patrolling ghosts.
 */
export function braid(m: Maze, rng: Rng, fraction = 0.12): void {
  const count = Math.floor(m.cols * m.rows * fraction);
  for (let i = 0; i < count; i++) {
    const x = rng.int(0, m.cols - 1);
    const y = rng.int(0, m.rows - 1);
    const d = rng.pick(DIRS);
    if (inBounds(m, x + d.dx, y + d.dy)) carve(m, x, y, d);
  }
}

/** BFS distance field from a cell; -1 = unreachable. */
export function bfsDist(m: Maze, sx: number, sy: number): Int32Array {
  const dist = new Int32Array(m.cols * m.rows).fill(-1);
  const queue: Array<[number, number]> = [[sx, sy]];
  dist[cellIndex(m, sx, sy)] = 0;
  while (queue.length) {
    const [x, y] = queue.shift()!;
    for (const d of DIRS) {
      if (m.walls[cellIndex(m, x, y)] & d.bit) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (inBounds(m, nx, ny) && dist[cellIndex(m, nx, ny)] < 0) {
        dist[cellIndex(m, nx, ny)] = dist[cellIndex(m, x, y)] + 1;
        queue.push([nx, ny]);
      }
    }
  }
  return dist;
}

// ---------------------------------------------------------------- Levels

export const MAX_LEVEL = 8;

export interface LevelConfig {
  cols: number;
  rows: number;
  enemies: number;
  gems: number;
  traps: number;
  hearts: number;
  /** Ghost speed in cells per second. */
  enemySpeed: number;
  /** Fog-of-war sight radius in cells. */
  vision: number;
}

export function levelConfig(level: number): LevelConfig {
  return {
    cols: Math.min(15 + level * 2, 31),
    rows: Math.min(9 + level, 17),
    enemies: Math.min(1 + Math.floor(level * 0.8), 7),
    gems: 4 + level,
    traps: 2 + level * 2,
    hearts: level % 3 === 0 ? 1 : 0,
    enemySpeed: 0.55 + level * 0.09,
    vision: Math.max(3.2, 5.2 - level * 0.22),
  };
}

export interface Cell {
  x: number;
  y: number;
}

export interface LevelLayout {
  maze: Maze;
  algorithm: MazeAlgorithm;
  config: LevelConfig;
  start: Cell;
  exit: Cell;
  /** Shortest-path length start → exit; shown as "par". */
  par: number;
  key: Cell | null;
  gems: Cell[];
  traps: Cell[];
  hearts: Cell[];
  enemySpawns: Cell[];
}

/** Build one fully-populated level, deterministically from the RNG. */
export function buildLevel(
  level: number,
  rng: Rng,
  algoOffset = 0,
): LevelLayout {
  const config = levelConfig(level);
  const algoIndex = (level - 1 + algoOffset) % GENERATORS.length;
  const maze = GENERATORS[algoIndex](config.cols, config.rows, rng);
  braid(maze, rng);

  const dist = bfsDist(maze, 0, 0);
  let far = 0;
  for (let i = 0; i < dist.length; i++) if (dist[i] > dist[far]) far = i;
  const exit: Cell = { x: far % config.cols, y: Math.floor(far / config.cols) };
  const par = dist[far];

  const used = new Set<number>([0, far]);
  const freeCell = (minDist: number): Cell | null => {
    for (let t = 0; t < 300; t++) {
      const x = rng.int(0, config.cols - 1);
      const y = rng.int(0, config.rows - 1);
      const i = cellIndex(maze, x, y);
      if (!used.has(i) && dist[i] >= minDist) {
        used.add(i);
        return { x, y };
      }
    }
    return null;
  };
  const scatter = (n: number, minDist: number): Cell[] => {
    const out: Cell[] = [];
    for (let i = 0; i < n; i++) {
      const c = freeCell(minDist);
      if (c) out.push(c);
    }
    return out;
  };

  return {
    maze,
    algorithm: ALGORITHMS[algoIndex],
    config,
    start: { x: 0, y: 0 },
    exit,
    par,
    key: freeCell(Math.floor(par * 0.45)),
    gems: scatter(config.gems, 3),
    traps: scatter(config.traps, 4),
    hearts: scatter(config.hearts, 5),
    enemySpawns: scatter(config.enemies, Math.floor(par * 0.55)),
  };
}

// ---------------------------------------------------------------- Scoring

export interface LevelBonus {
  base: number;
  timeBonus: number;
  stepBonus: number;
  gained: number;
}

export const SCORE = { gem: 50, key: 150, clearBase: 300 } as const;

export function levelBonus(par: number, seconds: number, steps: number): LevelBonus {
  const timeBonus = Math.max(0, Math.round((par * 2.2 - seconds) * 5));
  const stepBonus = Math.max(0, (par * 2 - steps) * 2);
  return {
    base: SCORE.clearBase,
    timeBonus,
    stepBonus,
    gained: SCORE.clearBase + timeBonus + stepBonus,
  };
}

// ---------------------------------------------------------------- State

export type Screen = "menu" | "playing" | "levelclear" | "gameover" | "victory";

export interface Actor extends Cell {
  /** Smoothed render position in cell units. */
  px: number;
  py: number;
}

export interface Enemy extends Actor {
  tx: number;
  ty: number;
  prog: number;
  lastDir: number;
  hue: number;
}

export interface GameState {
  screen: Screen;
  seed: string;
  level: number;
  score: number;
  hp: number;
  maxHp: number;
  steps: number;
  levelTime: number;
  totalTime: number;
  totalSteps: number;
  totalGems: number;
  hasKey: boolean;
  fog: boolean;
  paused: boolean;
  layout: LevelLayout | null;
  player: Actor & { dir: number };
  enemies: Enemy[];
}

/** Enemy step choice: chase when close, otherwise wander without U-turns. */
export function chooseEnemyDir(
  maze: Maze,
  e: Enemy,
  player: Cell,
  rng: Rng,
): number {
  const opts = DIRS.map((d, i) => ({ d, i })).filter(
    ({ d }) =>
      !(maze.walls[cellIndex(maze, e.x, e.y)] & d.bit) &&
      inBounds(maze, e.x + d.dx, e.y + d.dy),
  );
  if (!opts.length) return -1;
  const near = Math.abs(e.x - player.x) + Math.abs(e.y - player.y) <= 6;
  if (near && rng.float() < 0.72) {
    opts.sort(
      (a, b) =>
        Math.abs(e.x + a.d.dx - player.x) + Math.abs(e.y + a.d.dy - player.y) -
        (Math.abs(e.x + b.d.dx - player.x) + Math.abs(e.y + b.d.dy - player.y)),
    );
    return opts[0].i;
  }
  const noBack = opts.filter((o) => o.i !== (e.lastDir + 2) % 4);
  return rng.pick(noBack.length ? noBack : opts).i;
}
