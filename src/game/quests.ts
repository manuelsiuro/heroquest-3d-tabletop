import {
  CombatDieFace,
  Door,
  Furniture,
  Hero,
  HeroClass,
  Monster,
  MonsterType,
  QuestDefinition,
  SpellDef,
  Trap,
} from './types';

export const BOARD_COLS = 26;
export const BOARD_ROWS = 19;

// Room ID 0 = corridor. Rooms 1..21 = distinct rooms on the 26x19 HeroQuest board.
export const ROOM_RECTS: Array<{
  id: number;
  name: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  floorTheme: 'sandstone' | 'slate' | 'moss' | 'crimson' | 'hall';
}> = [
  // NW Quadrant
  { id: 1, name: 'Stairway Chamber', x1: 1, y1: 1, x2: 4, y2: 4, floorTheme: 'sandstone' },
  { id: 2, name: 'Guardroom', x1: 5, y1: 1, x2: 8, y2: 4, floorTheme: 'slate' },
  { id: 3, name: 'Armory', x1: 9, y1: 1, x2: 11, y2: 5, floorTheme: 'sandstone' },
  { id: 4, name: 'Barracks', x1: 1, y1: 5, x2: 4, y2: 8, floorTheme: 'slate' },
  { id: 5, name: 'Orc Quarters', x1: 5, y1: 5, x2: 8, y2: 8, floorTheme: 'moss' },

  // NE Quadrant
  { id: 6, name: 'Alchemist Study', x1: 14, y1: 1, x2: 16, y2: 5, floorTheme: 'moss' },
  { id: 7, name: 'Crypt of Bones', x1: 17, y1: 1, x2: 20, y2: 4, floorTheme: 'slate' },
  { id: 8, name: 'Relic Vault', x1: 21, y1: 1, x2: 24, y2: 4, floorTheme: 'crimson' },
  { id: 9, name: 'Library', x1: 17, y1: 5, x2: 20, y2: 8, floorTheme: 'sandstone' },
  { id: 10, name: 'War Room', x1: 21, y1: 5, x2: 24, y2: 8, floorTheme: 'slate' },

  // Center Great Hall
  { id: 11, name: 'Central Throne Hall', x1: 10, y1: 7, x2: 15, y2: 11, floorTheme: 'hall' },

  // SW Quadrant
  { id: 12, name: 'Torture Chamber', x1: 1, y1: 10, x2: 4, y2: 13, floorTheme: 'crimson' },
  { id: 13, name: 'Prison Cell', x1: 5, y1: 10, x2: 8, y2: 13, floorTheme: 'slate' },
  { id: 14, name: 'Storage Cellar', x1: 1, y1: 14, x2: 4, y2: 17, floorTheme: 'sandstone' },
  { id: 15, name: 'Garrison', x1: 5, y1: 14, x2: 8, y2: 17, floorTheme: 'moss' },
  { id: 16, name: 'Chapel of Dread', x1: 9, y1: 13, x2: 11, y2: 17, floorTheme: 'crimson' },

  // SE Quadrant
  { id: 17, name: 'Sorcerer Sanctum', x1: 17, y1: 10, x2: 20, y2: 13, floorTheme: 'crimson' },
  { id: 18, name: 'Goblin Warren', x1: 21, y1: 10, x2: 24, y2: 13, floorTheme: 'moss' },
  { id: 19, name: 'Hall of Tombs', x1: 14, y1: 13, x2: 16, y2: 17, floorTheme: 'slate' },
  { id: 20, name: 'Treasury', x1: 17, y1: 14, x2: 20, y2: 17, floorTheme: 'sandstone' },
  { id: 21, name: 'Dark Shrine', x1: 21, y1: 14, x2: 24, y2: 17, floorTheme: 'crimson' },
];

// Precompute 26x19 grid of room IDs
export const BOARD_GRID: number[][] = (() => {
  const grid: number[][] = Array.from({ length: BOARD_ROWS }, () =>
    Array(BOARD_COLS).fill(0)
  );
  for (const r of ROOM_RECTS) {
    for (let y = r.y1; y <= r.y2; y++) {
      for (let x = r.x1; x <= r.x2; x++) {
        grid[y][x] = r.id;
      }
    }
  }
  return grid;
})();

export function getRoomAt(x: number, y: number): number {
  if (x < 0 || x >= BOARD_COLS || y < 0 || y >= BOARD_ROWS) return -1;
  return BOARD_GRID[y][x];
}

export function getRoomName(roomId: number): string {
  if (roomId === 0) return 'Dungeon Corridor';
  return ROOM_RECTS.find((r) => r.id === roomId)?.name ?? 'Unknown Chamber';
}

export function inBounds(x: number, y: number): boolean {
  return x >= 0 && x < BOARD_COLS && y >= 0 && y < BOARD_ROWS;
}

export function isWallBetween(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  doors: Door[]
): boolean {
  if (!inBounds(x1, y1) || !inBounds(x2, y2)) return true;
  if (Math.abs(x1 - x2) + Math.abs(y1 - y2) !== 1) return true;

  const r1 = getRoomAt(x1, y1);
  const r2 = getRoomAt(x2, y2);
  if (r1 === r2) return false;

  // Different regions => wall unless an open (or discovered open) door connects them
  const door = doors.find(
    (d) =>
      (d.x1 === x1 && d.y1 === y1 && d.x2 === x2 && d.y2 === y2) ||
      (d.x1 === x2 && d.y1 === y2 && d.x2 === x1 && d.y2 === y1)
  );
  if (door && door.open) return false;
  return true;
}

export function findDoorBetween(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  doors: Door[]
): Door | undefined {
  return doors.find(
    (d) =>
      (d.x1 === x1 && d.y1 === y1 && d.x2 === x2 && d.y2 === y2) ||
      (d.x1 === x2 && d.y1 === y2 && d.x2 === x1 && d.y2 === y1)
  );
}

export function isFurnitureOccupied(
  x: number,
  y: number,
  furniture: Furniture[]
): boolean {
  return furniture.some(
    (f) =>
      f.revealed &&
      x >= f.x &&
      x < f.x + f.width &&
      y >= f.y &&
      y < f.y + f.depth
  );
}

export function computeReachableTiles(
  startX: number,
  startY: number,
  maxSteps: number,
  doors: Door[],
  furniture: Furniture[],
  heroes: Hero[],
  monsters: Monster[],
  isHeroMoving: boolean,
  canPassEnemies = false
): Map<string, Array<{ x: number; y: number }>> {
  const paths = new Map<string, Array<{ x: number; y: number }>>();
  if (maxSteps <= 0) return paths;

  const queue: Array<{ x: number; y: number; path: Array<{ x: number; y: number }> }> = [
    { x: startX, y: startY, path: [] },
  ];
  const bestDist = new Map<string, number>();
  bestDist.set(`${startX},${startY}`, 0);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.path.length >= maxSteps) continue;

    for (const [dx, dy] of dirs) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      if (!inBounds(nx, ny)) continue;
      if (isWallBetween(curr.x, curr.y, nx, ny, doors)) continue;
      if (isFurnitureOccupied(nx, ny, furniture)) continue;

      const enemyBlocking = isHeroMoving
        ? monsters.some((m) => m.alive && m.revealed && m.x === nx && m.y === ny)
        : heroes.some((h) => h.alive && !h.escaped && h.x === nx && h.y === ny);

      if (enemyBlocking && !canPassEnemies) continue;

      const allyOnTile = isHeroMoving
        ? heroes.some(
            (h) => h.alive && !h.escaped && h.x === nx && h.y === ny && !(h.x === startX && h.y === startY)
          )
        : monsters.some(
            (m) => m.alive && m.revealed && m.x === nx && m.y === ny && !(m.x === startX && m.y === startY)
          );

      const nextPath = [...curr.path, { x: nx, y: ny }];
      const key = `${nx},${ny}`;
      const prev = bestDist.get(key);
      if (prev === undefined || nextPath.length < prev) {
        bestDist.set(key, nextPath.length);
        // Can pass through allies, cannot stop on occupied tile
        if (!allyOnTile && !enemyBlocking) {
          paths.set(key, nextPath);
        }
        queue.push({ x: nx, y: ny, path: nextPath });
      }
    }
  }

  return paths;
}

export function findShortestPath(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  doors: Door[],
  furniture: Furniture[],
  heroes: Hero[],
  monsters: Monster[],
  isHeroMoving: boolean
): Array<{ x: number; y: number }> | null {
  const queue: Array<{ x: number; y: number; path: Array<{ x: number; y: number }> }> = [
    { x: startX, y: startY, path: [] },
  ];
  const visited = new Set<string>([`${startX},${startY}`]);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.x === targetX && curr.y === targetY) {
      return curr.path;
    }

    for (const [dx, dy] of dirs) {
      const nx = curr.x + dx;
      const ny = curr.y + dy;
      const key = `${nx},${ny}`;
      if (visited.has(key) || !inBounds(nx, ny)) continue;
      if (isWallBetween(curr.x, curr.y, nx, ny, doors)) continue;
      if (isFurnitureOccupied(nx, ny, furniture)) continue;

      const isTarget = nx === targetX && ny === targetY;
      const blockedByUnit =
        !isTarget &&
        (heroes.some((h) => h.alive && !h.escaped && h.x === nx && h.y === ny) ||
          monsters.some((m) => m.alive && m.revealed && m.x === nx && m.y === ny));

      if (blockedByUnit) continue;

      visited.add(key);
      queue.push({ x: nx, y: ny, path: [...curr.path, { x: nx, y: ny }] });
    }
  }
  return null;
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  doors: Door[]
): boolean {
  if (x1 === x2 && y1 === y2) return true;
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 4;
  let prevX = x1;
  let prevY = y1;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const cx = Math.round(x1 + (x2 - x1) * t);
    const cy = Math.round(y1 + (y2 - y1) * t);
    if (cx !== prevX || cy !== prevY) {
      // Check step by step orthogonal transitions if diagonal occurred
      if (cx !== prevX && cy !== prevY) {
        const pathA =
          !isWallBetween(prevX, prevY, cx, prevY, doors) &&
          !isWallBetween(cx, prevY, cx, cy, doors);
        const pathB =
          !isWallBetween(prevX, prevY, prevX, cy, doors) &&
          !isWallBetween(prevX, cy, cx, cy, doors);
        if (!pathA && !pathB) return false;
      } else if (isWallBetween(prevX, prevY, cx, cy, doors)) {
        return false;
      }
      prevX = cx;
      prevY = cy;
    }
  }
  return true;
}

export function rollCombatDice(count: number): CombatDieFace[] {
  const faces: CombatDieFace[] = [
    'skull',
    'skull',
    'skull',
    'white_shield',
    'white_shield',
    'black_shield',
  ];
  const result: CombatDieFace[] = [];
  for (let i = 0; i < count; i++) {
    result.push(faces[Math.floor(Math.random() * 6)]);
  }
  return result;
}

export function roll2d6(): [number, number] {
  return [1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)];
}

export const ALL_SPELLS: Record<string, SpellDef> = {
  heal_body: {
    id: 'heal_body',
    name: 'Heal Body',
    element: 'Earth',
    description: 'Restores up to 4 lost Body Points to any Hero in sight.',
    targetType: 'ally',
    range: 'los',
    healAmount: 4,
  },
  rock_skin: {
    id: 'rock_skin',
    name: 'Rock Skin',
    element: 'Earth',
    description: 'Grants +1 Defend Die until the Hero suffers damage.',
    targetType: 'ally',
    range: 'los',
    effect: 'rock_skin',
  },
  pass_rock: {
    id: 'pass_rock',
    name: 'Swift Wind',
    element: 'Air',
    description: 'Adds +4 movement steps to the active Hero this turn.',
    targetType: 'self',
    range: 'self',
    effect: 'swift_wind',
  },
  ball_of_flame: {
    id: 'ball_of_flame',
    name: 'Ball of Flame',
    element: 'Fire',
    description: 'Hurls fire at a visible monster for 2 guaranteed damage (roll 2 dice, skulls hit).',
    targetType: 'enemy',
    range: 'los',
    damageDice: 3,
  },
  fire_of_wrath: {
    id: 'fire_of_wrath',
    name: 'Fire of Wrath',
    element: 'Fire',
    description: 'Sears any visible monster anywhere in line of sight (2 attack dice).',
    targetType: 'enemy',
    range: 'los',
    damageDice: 2,
  },
  courage: {
    id: 'courage',
    name: 'Courage',
    element: 'Fire',
    description: 'Empowers a Hero with +2 Attack Dice on their next strike.',
    targetType: 'ally',
    range: 'los',
    effect: 'courage',
  },
  water_of_healing: {
    id: 'water_of_healing',
    name: 'Water of Healing',
    element: 'Water',
    description: 'Restores up to 4 lost Body Points to any Hero in sight.',
    targetType: 'ally',
    range: 'los',
    healAmount: 4,
  },
  sleep: {
    id: 'sleep',
    name: 'Sleep',
    element: 'Water',
    description: 'Puts a monster to sleep until it is attacked or wakes up.',
    targetType: 'enemy',
    range: 'los',
    effect: 'sleep',
  },
  veil_of_mist: {
    id: 'veil_of_mist',
    name: 'Veil of Mist',
    element: 'Water',
    description: 'Allows the caster to pass through monster squares this turn.',
    targetType: 'self',
    range: 'self',
    effect: 'veil_of_mist',
  },
  genie: {
    id: 'genie',
    name: 'Genie',
    element: 'Air',
    description: 'Summons a Genie to strike any visible monster with 5 Attack Dice.',
    targetType: 'enemy',
    range: 'los',
    damageDice: 5,
  },
  tempest: {
    id: 'tempest',
    name: 'Tempest',
    element: 'Air',
    description: 'Whirlwind stuns a visible monster so it skips its next turn.',
    targetType: 'enemy',
    range: 'los',
    effect: 'sleep',
  },
};

export function createHeroesForQuest(spawns: Array<{ x: number; y: number }>): Hero[] {
  const templates: Array<{
    id: string;
    name: string;
    heroClass: HeroClass;
    body: number;
    mind: number;
    attackDice: number;
    defendDice: number;
    spells: SpellDef[];
  }> = [
    {
      id: 'barbarian',
      name: 'Barbarian',
      heroClass: 'barbarian',
      body: 8,
      mind: 2,
      attackDice: 3,
      defendDice: 2,
      spells: [],
    },
    {
      id: 'dwarf',
      name: 'Dwarf',
      heroClass: 'dwarf',
      body: 7,
      mind: 3,
      attackDice: 2,
      defendDice: 2,
      spells: [],
    },
    {
      id: 'elf',
      name: 'Elf',
      heroClass: 'elf',
      body: 6,
      mind: 4,
      attackDice: 2,
      defendDice: 2,
      spells: [ALL_SPELLS.heal_body, ALL_SPELLS.rock_skin, ALL_SPELLS.pass_rock],
    },
    {
      id: 'wizard',
      name: 'Wizard',
      heroClass: 'wizard',
      body: 4,
      mind: 6,
      attackDice: 1,
      defendDice: 2,
      spells: [
        ALL_SPELLS.ball_of_flame,
        ALL_SPELLS.fire_of_wrath,
        ALL_SPELLS.courage,
        ALL_SPELLS.water_of_healing,
        ALL_SPELLS.sleep,
        ALL_SPELLS.veil_of_mist,
        ALL_SPELLS.genie,
        ALL_SPELLS.tempest,
      ],
    },
  ];

  return templates.map((t, idx) => ({
    id: t.id,
    name: t.name,
    heroClass: t.heroClass,
    x: spawns[idx]?.x ?? 1 + (idx % 2),
    y: spawns[idx]?.y ?? 1 + Math.floor(idx / 2),
    body: t.body,
    maxBody: t.body,
    mind: t.mind,
    maxMind: t.mind,
    attackDice: t.attackDice,
    defendDice: t.defendDice,
    gold: 0,
    potions: idx === 3 ? 1 : 0,
    spells: t.spells,
    usedSpells: [],
    hasMoved: false,
    hasActed: false,
    movementRolled: null,
    movementLeft: 0,
    buffs: {
      rockSkin: false,
      courage: false,
      veilOfMist: false,
    },
    alive: true,
    escaped: false,
    hasObjectiveItem: false,
  }));
}

export const MONSTER_STATS: Record<
  MonsterType,
  {
    label: string;
    body: number;
    mind: number;
    attackDice: number;
    defendDice: number;
    moveRange: number;
  }
> = {
  goblin: { label: 'Goblin', body: 1, mind: 1, attackDice: 2, defendDice: 1, moveRange: 10 },
  orc: { label: 'Orc', body: 1, mind: 2, attackDice: 3, defendDice: 2, moveRange: 8 },
  skeleton: { label: 'Skeleton', body: 1, mind: 0, attackDice: 2, defendDice: 2, moveRange: 6 },
  zombie: { label: 'Zombie', body: 1, mind: 0, attackDice: 2, defendDice: 3, moveRange: 4 },
  mummy: { label: 'Mummy', body: 2, mind: 0, attackDice: 3, defendDice: 4, moveRange: 4 },
  fimir: { label: 'Fimir', body: 2, mind: 3, attackDice: 3, defendDice: 3, moveRange: 6 },
  chaos_warrior: {
    label: 'Chaos Warrior',
    body: 3,
    mind: 3,
    attackDice: 4,
    defendDice: 4,
    moveRange: 6,
  },
  gargoyle: { label: 'Gargoyle', body: 3, mind: 4, attackDice: 4, defendDice: 5, moveRange: 6 },
};

function makeMonster(
  id: string,
  type: MonsterType,
  x: number,
  y: number,
  override?: Partial<Omit<Monster, 'revealed' | 'asleep' | 'alive'>>
): Omit<Monster, 'revealed' | 'asleep' | 'alive'> {
  const s = MONSTER_STATS[type];
  return {
    id,
    name: override?.name ?? s.label,
    type,
    x,
    y,
    body: override?.body ?? s.body,
    maxBody: override?.body ?? s.body,
    mind: override?.mind ?? s.mind,
    attackDice: override?.attackDice ?? s.attackDice,
    defendDice: override?.defendDice ?? s.defendDice,
    moveRange: override?.moveRange ?? s.moveRange,
    isBoss: override?.isBoss ?? false,
  };
}

export const QUESTS: QuestDefinition[] = [
  {
    id: 'quest_1_trial',
    number: 1,
    title: 'The Trial',
    subtitle: 'Quest I · Prove Your Courage',
    briefing:
      'You have entered the catacombs beneath Fellmarg’s Tomb. Explore the chambers, vanquish the guards, and destroy Verag the Gargoyle in the Central Throne Hall.',
    objectiveSummary: 'Defeat Verag the Gargoyle in the Central Throne Hall.',
    objectiveType: 'defeat_boss',
    bossName: 'Verag',
    stairway: { x: 2, y: 2 },
    heroSpawns: [
      { x: 1, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 1 },
      { x: 2, y: 3 },
    ],
    doors: [
      { id: 'd1', x1: 4, y1: 2, x2: 5, y2: 2 }, // R1 -> R2
      { id: 'd2', x1: 2, y1: 4, x2: 2, y2: 5 }, // R1 -> R4
      { id: 'd3', x1: 6, y1: 0, x2: 6, y2: 1 }, // Corr -> R2
      { id: 'd4', x1: 4, y1: 6, x2: 5, y2: 6 }, // R4 -> R5
      { id: 'd5', x1: 8, y1: 6, x2: 9, y2: 6 }, // R5 -> Ring Corr
      { id: 'd6', x1: 10, y1: 5, x2: 10, y2: 6 }, // R3 -> Ring Corr
      { id: 'd7', x1: 11, y1: 3, x2: 12, y2: 3 }, // R3 -> Center N Corr
      { id: 'd8', x1: 12, y1: 6, x2: 12, y2: 7 }, // Ring Corr -> R11 Throne
      { id: 'd9', x1: 15, y1: 9, x2: 16, y2: 9 }, // R11 Throne -> Ring E
      { id: 'd10', x1: 16, y1: 8, x2: 17, y2: 8 }, // Ring E -> R9
      { id: 'd11', x1: 19, y1: 4, x2: 19, y2: 5 }, // R7 -> R9
      { id: 'd12', x1: 16, y1: 3, x2: 17, y2: 3 }, // R6 -> R7
      { id: 'd13', x1: 13, y1: 3, x2: 14, y2: 3 }, // Center N Corr -> R6
      { id: 'd14', x1: 2, y1: 9, x2: 2, y2: 10 }, // W Corr -> R12
      { id: 'd15', x1: 4, y1: 11, x2: 5, y2: 11 }, // R12 -> R13
      { id: 'd16', x1: 6, y1: 13, x2: 6, y2: 14 }, // R13 -> R15
      { id: 'd17', x1: 8, y1: 15, x2: 9, y2: 15 }, // R15 -> R16
      { id: 'd18', x1: 11, y1: 15, x2: 12, y2: 15 }, // R16 -> Center S Corr
      { id: 'd19', x1: 13, y1: 15, x2: 14, y2: 15 }, // Center S Corr -> R19
      { id: 'd20', x1: 16, y1: 11, x2: 17, y2: 11 }, // Ring E -> R17
      { id: 'd21', x1: 18, y1: 13, x2: 18, y2: 14 }, // R17 -> R20
      { id: 'd22', x1: 10, y1: 11, x2: 10, y2: 12 }, // R11 -> Ring S
      // Secret shortcut between R2 and R3
      { id: 's1', x1: 8, y1: 2, x2: 9, y2: 2, isSecret: true, discovered: false },
    ],
    monsters: [
      makeMonster('m1', 'goblin', 6, 2),
      makeMonster('m2', 'orc', 7, 3),
      makeMonster('m3', 'orc', 2, 6),
      makeMonster('m4', 'goblin', 3, 7),
      makeMonster('m5', 'orc', 6, 6),
      makeMonster('m6', 'fimir', 7, 7),
      makeMonster('m7', 'skeleton', 10, 2),
      makeMonster('m8', 'skeleton', 10, 4),
      makeMonster('m9', 'zombie', 15, 2),
      makeMonster('m10', 'mummy', 18, 2),
      makeMonster('m11', 'skeleton', 19, 3),
      makeMonster('m12', 'orc', 2, 12),
      makeMonster('m13', 'chaos_warrior', 6, 11),
      makeMonster('m14', 'goblin', 18, 12),
      makeMonster('m15', 'mummy', 15, 15),
      // Central Throne Hall Boss + Guards
      makeMonster('m_boss_verag', 'gargoyle', 12, 9, {
        name: 'Verag',
        body: 4,
        attackDice: 4,
        defendDice: 5,
        isBoss: true,
      }),
      makeMonster('m_guard_1', 'chaos_warrior', 11, 8),
      makeMonster('m_guard_2', 'orc', 14, 10),
    ],
    chests: [
      { id: 'c1', x: 1, y: 7, roomId: 4, gold: 40, potion: true },
      { id: 'c2', x: 20, y: 1, roomId: 7, gold: 75 },
      { id: 'c3', x: 14, y: 7, roomId: 11, gold: 150, potion: true },
      { id: 'c4', x: 19, y: 16, roomId: 20, gold: 100, trapDamage: 1 },
    ],
    furniture: [
      { id: 'f1', type: 'table', x: 6, y: 1, width: 2, depth: 1, rotation: 0, roomId: 2 },
      { id: 'f2', type: 'weapon_rack', x: 9, y: 1, width: 1, depth: 2, rotation: 0, roomId: 3 },
      { id: 'f3', type: 'alchemist_bench', x: 14, y: 1, width: 2, depth: 1, rotation: 0, roomId: 6 },
      { id: 'f4', type: 'tomb', x: 18, y: 1, width: 1, depth: 2, rotation: 0, roomId: 7 },
      { id: 'f5', type: 'bookcase', x: 17, y: 5, width: 2, depth: 1, rotation: 0, roomId: 9 },
      { id: 'f6', type: 'throne', x: 12, y: 7, width: 1, depth: 1, rotation: 0, roomId: 11 },
      { id: 'f7', type: 'sorcerer_table', x: 18, y: 10, width: 2, depth: 1, rotation: 0, roomId: 17 },
      { id: 'f8', type: 'tomb', x: 15, y: 16, width: 1, depth: 2, rotation: 0, roomId: 19 },
    ],
    traps: [
      { id: 't1', x: 12, y: 5, type: 'pit' },
      { id: 't2', x: 16, y: 6, type: 'spear' },
      { id: 't3', x: 9, y: 10, type: 'pit' },
    ],
    roomTreasureSearched: [],
  },
  {
    id: 'quest_2_ragnar',
    number: 2,
    title: 'Rescue of Sir Ragnar',
    subtitle: 'Quest II · Prison Break',
    briefing:
      'Sir Ragnar, one of the Emperor’s most powerful knights, has been captured. Locate him in the Prison Cell, unlock his chains, and escort him safely back to the Stairway.',
    objectiveSummary: 'Find Sir Ragnar in the dungeon and return a Hero with him to the Stairway.',
    objectiveType: 'rescue_ragnar',
    stairway: { x: 2, y: 2 },
    heroSpawns: [
      { x: 1, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 1 },
      { x: 2, y: 3 },
    ],
    doors: [
      { id: 'd1', x1: 2, y1: 4, x2: 2, y2: 5 },
      { id: 'd2', x1: 0, y1: 6, x2: 1, y2: 6 },
      { id: 'd3', x1: 4, y1: 2, x2: 5, y2: 2 },
      { id: 'd4', x1: 8, y1: 2, x2: 9, y2: 2 },
      { id: 'd5', x1: 11, y1: 4, x2: 12, y2: 4 },
      { id: 'd6', x1: 12, y1: 6, x2: 12, y2: 7 },
      { id: 'd7', x1: 9, y1: 9, x2: 10, y2: 9 },
      { id: 'd8', x1: 8, y1: 11, x2: 9, y2: 11 }, // Ring -> R13 Prison Cell
      { id: 'd9', x1: 4, y1: 11, x2: 5, y2: 11 }, // R12 -> R13
      { id: 'd10', x1: 2, y1: 9, x2: 2, y2: 10 }, // W Corr -> R12
      { id: 'd11', x1: 13, y1: 2, x2: 14, y2: 2 },
      { id: 'd12', x1: 16, y1: 3, x2: 17, y2: 3 },
      { id: 'd13', x1: 15, y1: 10, x2: 16, y2: 10 },
      { id: 'd14', x1: 12, y1: 11, x2: 12, y2: 12 },
      { id: 's1', x1: 6, y1: 8, x2: 6, y2: 9, isSecret: true, discovered: false },
    ],
    monsters: [
      makeMonster('m1', 'orc', 6, 3),
      makeMonster('m2', 'goblin', 7, 1),
      makeMonster('m3', 'orc', 10, 3),
      makeMonster('m4', 'fimir', 11, 8),
      makeMonster('m5', 'orc', 14, 10),
      makeMonster('m6', 'chaos_warrior', 12, 10),
      makeMonster('m7', 'goblin', 2, 11),
      makeMonster('m8', 'orc', 3, 12),
      makeMonster('m9', 'fimir', 6, 12),
      makeMonster('m10', 'orc', 7, 10),
      makeMonster('m11', 'goblin', 15, 3),
      makeMonster('m12', 'chaos_warrior', 18, 2),
    ],
    chests: [
      { id: 'c1', x: 1, y: 12, roomId: 12, gold: 80, potion: true },
      { id: 'c2', x: 15, y: 7, roomId: 11, gold: 120 },
      { id: 'c3', x: 20, y: 1, roomId: 7, gold: 100, potion: true },
    ],
    furniture: [
      { id: 'f1', type: 'table', x: 6, y: 1, width: 2, depth: 1, rotation: 0, roomId: 2 },
      { id: 'f2', type: 'throne', x: 13, y: 7, width: 1, depth: 1, rotation: 0, roomId: 11 },
      { id: 'f3', type: 'weapon_rack', x: 1, y: 10, width: 1, depth: 2, rotation: 0, roomId: 12 },
      { id: 'f4', type: 'bookcase', x: 14, y: 1, width: 2, depth: 1, rotation: 0, roomId: 6 },
    ],
    traps: [
      { id: 't1', x: 9, y: 7, type: 'pit' },
      { id: 't2', x: 12, y: 12, type: 'pit' },
      { id: 't3', x: 3, y: 9, type: 'spear' },
    ],
    companion: { id: 'sir_ragnar', name: 'Sir Ragnar', x: 5, y: 12 },
    roomTreasureSearched: [],
  },
  {
    id: 'quest_3_melar',
    number: 3,
    title: 'Maze of Melar',
    subtitle: 'Quest III · Talisman of Lore',
    briefing:
      'Long ago, the wizard Melar forged the Talisman of Lore. Brave his undead guardians, uncover the secret vaults, and claim the Talisman from the Dark Shrine.',
    objectiveSummary: 'Claim the Talisman of Lore from the chest in the Dark Shrine (SE corner).',
    objectiveType: 'find_artifact',
    artifactName: 'Talisman of Lore',
    stairway: { x: 2, y: 2 },
    heroSpawns: [
      { x: 1, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 1 },
      { x: 2, y: 3 },
    ],
    doors: [
      { id: 'd1', x1: 4, y1: 2, x2: 5, y2: 2 },
      { id: 'd2', x1: 8, y1: 2, x2: 9, y2: 2 },
      { id: 'd3', x1: 11, y1: 2, x2: 12, y2: 2 },
      { id: 'd4', x1: 13, y1: 3, x2: 14, y2: 3 },
      { id: 'd5', x1: 16, y1: 3, x2: 17, y2: 3 },
      { id: 'd6', x1: 20, y1: 2, x2: 21, y2: 2 },
      { id: 'd7', x1: 22, y1: 4, x2: 22, y2: 5 },
      { id: 'd8', x1: 22, y1: 8, x2: 22, y2: 9 },
      { id: 'd9', x1: 22, y1: 9, x2: 22, y2: 10 },
      { id: 'd10', x1: 22, y1: 13, x2: 22, y2: 14 },
      { id: 'd11', x1: 16, y1: 9, x2: 17, y2: 9 },
      { id: 'd12', x1: 15, y1: 9, x2: 16, y2: 9 },
      { id: 'd13', x1: 12, y1: 11, x2: 12, y2: 12 },
      { id: 'd14', x1: 13, y1: 15, x2: 14, y2: 15 },
      { id: 'd15', x1: 16, y1: 15, x2: 17, y2: 15 },
      { id: 'd16', x1: 20, y1: 15, x2: 21, y2: 15 },
      { id: 's1', x1: 19, y1: 8, x2: 19, y2: 9, isSecret: true, discovered: false },
      { id: 's2', x1: 19, y1: 9, x2: 19, y2: 10, isSecret: true, discovered: false },
    ],
    monsters: [
      makeMonster('m1', 'skeleton', 6, 2),
      makeMonster('m2', 'skeleton', 10, 3),
      makeMonster('m3', 'zombie', 15, 2),
      makeMonster('m4', 'mummy', 18, 2),
      makeMonster('m5', 'skeleton', 22, 2),
      makeMonster('m6', 'chaos_warrior', 23, 6),
      makeMonster('m7', 'goblin', 22, 11),
      makeMonster('m8', 'fimir', 18, 12),
      makeMonster('m9', 'mummy', 15, 16),
      makeMonster('m10', 'chaos_warrior', 19, 15),
      makeMonster('m11', 'gargoyle', 22, 15, { name: 'Guardian Gargoyle', body: 4 }),
      makeMonster('m12', 'mummy', 23, 16),
      makeMonster('m13', 'chaos_warrior', 12, 9),
    ],
    chests: [
      { id: 'c1', x: 24, y: 1, roomId: 8, gold: 100, potion: true },
      { id: 'c2', x: 10, y: 10, roomId: 11, gold: 125 },
      {
        id: 'c3',
        x: 24,
        y: 17,
        roomId: 21,
        gold: 200,
        potion: true,
        objectiveItem: 'Talisman of Lore',
      },
    ],
    furniture: [
      { id: 'f1', type: 'alchemist_bench', x: 14, y: 1, width: 2, depth: 1, rotation: 0, roomId: 6 },
      { id: 'f2', type: 'tomb', x: 18, y: 1, width: 1, depth: 2, rotation: 0, roomId: 7 },
      { id: 'f3', type: 'sorcerer_table', x: 22, y: 6, width: 2, depth: 1, rotation: 0, roomId: 10 },
      { id: 'f4', type: 'throne', x: 12, y: 7, width: 1, depth: 1, rotation: 0, roomId: 11 },
      { id: 'f5', type: 'tomb', x: 14, y: 13, width: 1, depth: 2, rotation: 0, roomId: 19 },
      { id: 'f6', type: 'bookcase', x: 21, y: 14, width: 2, depth: 1, rotation: 0, roomId: 21 },
    ],
    traps: [
      { id: 't1', x: 12, y: 4, type: 'pit' },
      { id: 't2', x: 20, y: 9, type: 'spear' },
      { id: 't3', x: 23, y: 13, type: 'pit' },
      { id: 't4', x: 16, y: 11, type: 'pit' },
    ],
    roomTreasureSearched: [],
  },
];

export interface TreasureDrawResult {
  title: string;
  description: string;
  gold?: number;
  potion?: number;
  damage?: number;
  wanderingMonster?: MonsterType;
}

export function drawTreasureCard(): TreasureDrawResult {
  const roll = Math.random();
  if (roll < 0.28) {
    const gold = [25, 35, 50, 75][Math.floor(Math.random() * 4)];
    return {
      title: 'Gold Coins',
      description: `You uncover a hidden pouch containing ${gold} Gold Coins.`,
      gold,
    };
  }
  if (roll < 0.48) {
    return {
      title: 'Potion of Healing',
      description: 'You find a crimson vial! Use it anytime to restore up to 4 Body Points.',
      potion: 1,
    };
  }
  if (roll < 0.64) {
    return {
      title: 'Precious Gem',
      description: 'A sparkling jewel wedged beneath a loose stone worth 50 Gold Coins.',
      gold: 50,
    };
  }
  if (roll < 0.82) {
    return {
      title: 'Wandering Monster!',
      description: 'An Orc leaps from the shadows to ambush the searcher!',
      wanderingMonster: 'orc',
    };
  }
  return {
    title: 'Hazard Trap!',
    description: 'A rusted spring-dart fires from the wall, dealing 1 Body Point of damage.',
    damage: 1,
  };
}

export function getTrapAt(x: number, y: number, traps: Trap[]): Trap | undefined {
  return traps.find((t) => t.x === x && t.y === y && !t.disarmed);
}
