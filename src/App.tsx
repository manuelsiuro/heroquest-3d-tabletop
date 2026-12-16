import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Coins,
  Dices,
  DoorOpen,
  Eye,
  FlaskConical,
  Footprints,
  Heart,
  RotateCcw,
  ScrollText,
  Search,
  Shield,
  Sparkles,
  Sword,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CombatDiceDisplay } from './components/CombatDiceDisplay';
import { QuestModal, RulesModal, SpellModal } from './components/GameModals';
import { HeroQuestViewport } from './game/HeroQuestViewport';
import { soundFX } from './game/audio';
import {
  MONSTER_STATS,
  QUESTS,
  computeReachableTiles,
  createHeroesForQuest,
  drawTreasureCard,
  findShortestPath,
  getRoomAt,
  getRoomName,
  getTrapAt,
  hasLineOfSight,
  inBounds,
  roll2d6,
  rollCombatDice,
} from './game/quests';
import {
  ActionMode,
  CameraPreset,
  Chest,
  CombatLogEntry,
  Companion,
  DiceRollEvent,
  Door,
  Furniture,
  Hero,
  Monster,
  QuestDefinition,
  SpellDef,
  Trap,
  TurnPhase,
} from './game/types';

const STORAGE_KEY = 'heroquest_3d_completed_quests';

function cloneQuestState(quest: QuestDefinition) {
  const startRoom = getRoomAt(quest.stairway.x, quest.stairway.y);
  const revealedRooms = startRoom > 0 ? [startRoom] : [];

  const doors: Door[] = quest.doors.map((d) => ({ ...d, open: false }));
  const monsters: Monster[] = quest.monsters.map((m) => ({
    ...m,
    revealed: revealedRooms.includes(getRoomAt(m.x, m.y)),
    asleep: false,
    alive: true,
  }));
  const chests: Chest[] = quest.chests.map((c) => ({
    ...c,
    opened: false,
    revealed: revealedRooms.includes(c.roomId),
  }));
  const furniture: Furniture[] = quest.furniture.map((f) => ({
    ...f,
    revealed: revealedRooms.includes(f.roomId),
  }));
  const traps: Trap[] = quest.traps.map((t) => ({
    ...t,
    discovered: false,
    triggered: false,
    disarmed: false,
  }));
  const companion: Companion | null = quest.companion
    ? {
        ...quest.companion,
        rescued: false,
        revealed: revealedRooms.includes(getRoomAt(quest.companion.x, quest.companion.y)),
      }
    : null;
  const heroes = createHeroesForQuest(quest.heroSpawns);

  return {
    heroes,
    monsters,
    doors,
    chests,
    furniture,
    traps,
    companion,
    revealedRooms,
  };
}

export default function App() {
  const [quest, setQuest] = useState<QuestDefinition>(QUESTS[0]);
  const initial = useMemo(() => cloneQuestState(QUESTS[0]), []);

  const [heroes, setHeroes] = useState<Hero[]>(initial.heroes);
  const [monsters, setMonsters] = useState<Monster[]>(initial.monsters);
  const [doors, setDoors] = useState<Door[]>(initial.doors);
  const [chests, setChests] = useState<Chest[]>(initial.chests);
  const [furniture, setFurniture] = useState<Furniture[]>(initial.furniture);
  const [traps, setTraps] = useState<Trap[]>(initial.traps);
  const [companion, setCompanion] = useState<Companion | null>(initial.companion);
  const [revealedRooms, setRevealedRooms] = useState<number[]>(initial.revealedRooms);
  const [searchedRooms, setSearchedRooms] = useState<number[]>([]);

  const [activeHeroId, setActiveHeroId] = useState<string>(initial.heroes[0].id);
  const [turnNumber, setTurnNumber] = useState(1);
  const [turnPhase, setTurnPhase] = useState<TurnPhase>('HERO_TURN');
  const [actionMode, setActionMode] = useState<ActionMode>('default');
  const [pendingSpell, setPendingSpell] = useState<SpellDef | null>(null);

  const [lastDice, setLastDice] = useState<DiceRollEvent | null>(null);
  const [logs, setLogs] = useState<CombatLogEntry[]>([
    {
      id: 1,
      turn: 1,
      text: `${QUESTS[0].title}: ${QUESTS[0].objectiveSummary}`,
      tone: 'info',
    },
  ]);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showSpellModal, setShowSpellModal] = useState(false);
  const [showQuestModal, setShowQuestModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showLogPanel, setShowLogPanel] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isAnimatingMove, setIsAnimatingMove] = useState(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('tabletop');
  const [cameraNonce, setCameraNonce] = useState(0);

  const [completedQuestIds, setCompletedQuestIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const nextIdRef = useRef(10);
  const addLog = useCallback(
    (text: string, tone: CombatLogEntry['tone'] = 'info') => {
      const id = ++nextIdRef.current;
      setLogs((prev) => [{ id, turn: turnNumber, text, tone }, ...prev].slice(0, 40));
    },
    [turnNumber]
  );

  const markQuestCompleted = useCallback((qId: string) => {
    setCompletedQuestIds((prev) => {
      if (prev.includes(qId)) return prev;
      const next = [...prev, qId];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const startQuest = useCallback((nextQuest: QuestDefinition) => {
    const state = cloneQuestState(nextQuest);
    setQuest(nextQuest);
    setHeroes(state.heroes);
    setMonsters(state.monsters);
    setDoors(state.doors);
    setChests(state.chests);
    setFurniture(state.furniture);
    setTraps(state.traps);
    setCompanion(state.companion);
    setRevealedRooms(state.revealedRooms);
    setSearchedRooms([]);
    setActiveHeroId(state.heroes[0].id);
    setTurnNumber(1);
    setTurnPhase('HERO_TURN');
    setActionMode('default');
    setPendingSpell(null);
    setLastDice(null);
    setShowQuestModal(false);
    setShowSpellModal(false);
    setIsAnimatingMove(false);
    setCameraPreset('tabletop');
    setCameraNonce((n) => n + 1);
    setLogs([
      {
        id: ++nextIdRef.current,
        turn: 1,
        text: `${nextQuest.title}: ${nextQuest.objectiveSummary}`,
        tone: 'info',
      },
    ]);
  }, []);

  const activeHero = useMemo(
    () => heroes.find((h) => h.id === activeHeroId) ?? heroes[0],
    [heroes, activeHeroId]
  );

  // Reachable tiles for active hero
  const reachablePaths = useMemo(() => {
    if (
      turnPhase !== 'HERO_TURN' ||
      !activeHero ||
      !activeHero.alive ||
      activeHero.movementLeft <= 0 ||
      isAnimatingMove
    ) {
      return new Map<string, Array<{ x: number; y: number }>>();
    }
    return computeReachableTiles(
      activeHero.x,
      activeHero.y,
      activeHero.movementLeft,
      doors,
      furniture,
      heroes,
      monsters,
      true,
      activeHero.buffs.veilOfMist
    );
  }, [turnPhase, activeHero, doors, furniture, heroes, monsters, isAnimatingMove]);

  // Adjacent closed doors (discovered if secret)
  const validDoorIds = useMemo(() => {
    if (turnPhase !== 'HERO_TURN' || !activeHero || !activeHero.alive) return [];
    return doors
      .filter((d) => {
        if (d.open) return false;
        if (d.isSecret && !d.discovered) return false;
        const adj1 = Math.abs(activeHero.x - d.x1) + Math.abs(activeHero.y - d.y1) === 0;
        const adj2 = Math.abs(activeHero.x - d.x2) + Math.abs(activeHero.y - d.y2) === 0;
        return adj1 || adj2;
      })
      .map((d) => d.id);
  }, [turnPhase, activeHero, doors]);

  // Adjacent revealed alive monsters
  const validAttackTargetIds = useMemo(() => {
    if (turnPhase !== 'HERO_TURN' || !activeHero || !activeHero.alive || activeHero.hasActed) {
      return [];
    }
    return monsters
      .filter((m) => {
        if (!m.alive || !m.revealed) return false;
        const dist = Math.abs(m.x - activeHero.x) + Math.abs(m.y - activeHero.y);
        return dist === 1;
      })
      .map((m) => m.id);
  }, [turnPhase, activeHero, monsters]);

  // Valid spell targets if spell_target mode
  const validSpellTargetIds = useMemo(() => {
    if (
      turnPhase !== 'HERO_TURN' ||
      actionMode !== 'spell_target' ||
      !pendingSpell ||
      !activeHero
    ) {
      return [];
    }
    if (pendingSpell.targetType === 'enemy') {
      return monsters
        .filter(
          (m) =>
            m.alive &&
            m.revealed &&
            hasLineOfSight(activeHero.x, activeHero.y, m.x, m.y, doors)
        )
        .map((m) => m.id);
    }
    if (pendingSpell.targetType === 'ally') {
      return heroes
        .filter(
          (h) =>
            h.alive &&
            !h.escaped &&
            hasLineOfSight(activeHero.x, activeHero.y, h.x, h.y, doors)
        )
        .map((h) => h.id);
    }
    return [];
  }, [turnPhase, actionMode, pendingSpell, activeHero, monsters, heroes, doors]);

  // Check quest victory & defeat conditions
  const evaluateVictoryDefeat = useCallback(
    (nextHeroes: Hero[], nextMonsters: Monster[], nextCompanion: Companion | null) => {
      if (nextHeroes.every((h) => !h.alive)) {
        soundFX.defeat();
        setTurnPhase('QUEST_LOST');
        addLog('All Heroes have fallen in the dungeon. Zargon claims victory.', 'danger');
        return true;
      }

      if (quest.objectiveType === 'defeat_boss') {
        const boss = nextMonsters.find((m) => m.isBoss);
        if (boss && !boss.alive) {
          soundFX.victory();
          setTurnPhase('QUEST_WON');
          markQuestCompleted(quest.id);
          addLog(`Victory! ${boss.name} has been slain!`, 'victory');
          return true;
        }
      } else if (quest.objectiveType === 'rescue_ragnar') {
        if (
          nextCompanion?.rescued &&
          nextHeroes.some(
            (h) => h.alive && h.x === quest.stairway.x && h.y === quest.stairway.y
          )
        ) {
          soundFX.victory();
          setTurnPhase('QUEST_WON');
          markQuestCompleted(quest.id);
          addLog('Victory! Sir Ragnar has been escorted safely to the Stairway!', 'victory');
          return true;
        }
      } else if (quest.objectiveType === 'find_artifact') {
        if (nextHeroes.some((h) => h.alive && h.hasObjectiveItem)) {
          soundFX.victory();
          setTurnPhase('QUEST_WON');
          markQuestCompleted(quest.id);
          addLog(
            `Victory! You recovered the ${quest.artifactName ?? 'Artifact'}!`,
            'victory'
          );
          return true;
        }
      }
      return false;
    },
    [quest, addLog, markQuestCompleted]
  );

  // Reveal a room when a door opens
  const revealRoom = useCallback(
    (roomId: number) => {
      if (roomId <= 0) return;
      setRevealedRooms((prev) => (prev.includes(roomId) ? prev : [...prev, roomId]));
      setMonsters((prev) =>
        prev.map((m) => (getRoomAt(m.x, m.y) === roomId ? { ...m, revealed: true } : m))
      );
      setChests((prev) =>
        prev.map((c) => (c.roomId === roomId ? { ...c, revealed: true } : c))
      );
      setFurniture((prev) =>
        prev.map((f) => (f.roomId === roomId ? { ...f, revealed: true } : f))
      );
      setCompanion((prev) =>
        prev && getRoomAt(prev.x, prev.y) === roomId ? { ...prev, revealed: true } : prev
      );
    },
    []
  );

  // Action: Roll Movement (2d6)
  const handleRollMovement = useCallback(() => {
    if (
      turnPhase !== 'HERO_TURN' ||
      !activeHero ||
      !activeHero.alive ||
      activeHero.hasMoved ||
      activeHero.movementRolled !== null
    ) {
      return;
    }
    soundFX.diceRoll();
    const dice = roll2d6();
    const total = dice[0] + dice[1];
    setHeroes((prev) =>
      prev.map((h) =>
        h.id === activeHero.id ? { ...h, movementRolled: total, movementLeft: total } : h
      )
    );
    setActionMode('move');
    setLastDice({
      id: ++nextIdRef.current,
      label: 'Movement Roll',
      actorName: activeHero.name,
      kind: 'movement',
      movementDice: dice,
      summary: `${total} squares available`,
    });
    addLog(`${activeHero.name} rolled ${dice[0]} + ${dice[1]} = ${total} movement squares.`, 'info');
  }, [turnPhase, activeHero, addLog]);

  // Handle clicking a tile to walk step-by-step
  const handleTileClick = useCallback(
    async (tx: number, ty: number) => {
      if (
        turnPhase !== 'HERO_TURN' ||
        !activeHero ||
        !activeHero.alive ||
        isAnimatingMove
      ) {
        return;
      }
      const path = reachablePaths.get(`${tx},${ty}`);
      if (!path || path.length === 0) return;

      setIsAnimatingMove(true);
      let stepsUsed = 0;
      let currHeroes = heroes;
      let currTraps = traps;
      let currCompanion = companion;

      for (const step of path) {
        stepsUsed++;
        soundFX.step();

        // Update hero position one tile at a time
        currHeroes = currHeroes.map((h) =>
          h.id === activeHero.id
            ? {
                ...h,
                x: step.x,
                y: step.y,
                hasMoved: true,
                movementLeft: Math.max(0, h.movementLeft - 1),
              }
            : h
        );
        setHeroes(currHeroes);

        // Check rescue of Sir Ragnar
        if (
          currCompanion &&
          !currCompanion.rescued &&
          Math.abs(step.x - currCompanion.x) + Math.abs(step.y - currCompanion.y) <= 1
        ) {
          soundFX.chestOpen();
          currCompanion = { ...currCompanion, rescued: true };
          setCompanion(currCompanion);
          addLog(
            `${activeHero.name} freed Sir Ragnar! Return to the Stairway to escape!`,
            'victory'
          );
        }

        // Check if stepping onto a trap
        const trap = getTrapAt(step.x, step.y, currTraps);
        if (trap) {
          if (activeHero.heroClass === 'dwarf') {
            currTraps = currTraps.map((t) =>
              t.id === trap.id ? { ...t, discovered: true, disarmed: true } : t
            );
            setTraps(currTraps);
            addLog(`Dwarf spotted and disarmed a ${trap.type} trap!`, 'info');
          } else {
            soundFX.trapSpring();
            currTraps = currTraps.map((t) =>
              t.id === trap.id ? { ...t, discovered: true, triggered: true } : t
            );
            setTraps(currTraps);
            currHeroes = currHeroes.map((h) => {
              if (h.id !== activeHero.id) return h;
              const nextBody = Math.max(0, h.body - 1);
              return {
                ...h,
                body: nextBody,
                alive: nextBody > 0,
                movementLeft: 0,
              };
            });
            setHeroes(currHeroes);
            addLog(
              `${activeHero.name} triggered a ${trap.type} trap and lost 1 Body Point!`,
              'danger'
            );
            break;
          }
        }

        await new Promise((r) => setTimeout(r, 140));
      }

      setIsAnimatingMove(false);
      if (stepsUsed > 0) {
        evaluateVictoryDefeat(currHeroes, monsters, currCompanion);
      }
    },
    [
      turnPhase,
      activeHero,
      isAnimatingMove,
      reachablePaths,
      heroes,
      traps,
      companion,
      monsters,
      addLog,
      evaluateVictoryDefeat,
    ]
  );

  // Open an adjacent door
  const handleDoorClick = useCallback(
    (doorId: string) => {
      if (turnPhase !== 'HERO_TURN' || !activeHero || !activeHero.alive) return;
      const door = doors.find((d) => d.id === doorId);
      if (!door || door.open) return;
      if (door.isSecret && !door.discovered) return;

      const isAdj =
        (activeHero.x === door.x1 && activeHero.y === door.y1) ||
        (activeHero.x === door.x2 && activeHero.y === door.y2);

      if (!isAdj) {
        addLog(`Move ${activeHero.name} next to that door to open it.`, 'info');
        return;
      }

      soundFX.doorOpen();
      setDoors((prev) => prev.map((d) => (d.id === doorId ? { ...d, open: true } : d)));
      const r1 = getRoomAt(door.x1, door.y1);
      const r2 = getRoomAt(door.x2, door.y2);
      revealRoom(r1);
      revealRoom(r2);

      const enteredRoom = r1 > 0 && !revealedRooms.includes(r1) ? r1 : r2;
      addLog(
        `${activeHero.name} opened the door to ${getRoomName(enteredRoom)}.`,
        'info'
      );
      setActionMode('default');
    },
    [turnPhase, activeHero, doors, revealedRooms, revealRoom, addLog]
  );

  // Attack a monster with Combat Dice
  const executeHeroAttack = useCallback(
    (monster: Monster) => {
      if (!activeHero || activeHero.hasActed) return;
      const dist = Math.abs(monster.x - activeHero.x) + Math.abs(monster.y - activeHero.y);
      if (dist !== 1) {
        addLog(`${monster.name} is too far away for melee combat.`, 'info');
        return;
      }

      soundFX.diceRoll();
      const totalAtkDice = activeHero.attackDice + (activeHero.buffs.courage ? 2 : 0);
      const atkRoll = rollCombatDice(totalAtkDice);
      const defRoll = rollCombatDice(monster.defendDice);
      const skulls = atkRoll.filter((f) => f === 'skull').length;
      const blocks = defRoll.filter((f) => f === 'black_shield').length;
      const dmg = Math.max(0, skulls - blocks);

      if (dmg > 0) soundFX.swordHit();
      else soundFX.shieldBlock();

      const nextMonsters = monsters.map((m) => {
        if (m.id !== monster.id) return m;
        const nb = Math.max(0, m.body - dmg);
        return { ...m, body: nb, alive: nb > 0, asleep: false };
      });
      setMonsters(nextMonsters);

      const nextHeroes = heroes.map((h) =>
        h.id === activeHero.id
          ? { ...h, hasActed: true, buffs: { ...h.buffs, courage: false } }
          : h
      );
      setHeroes(nextHeroes);
      setActionMode('default');

      const summary =
        dmg > 0
          ? `${skulls} Skull${skulls === 1 ? '' : 's'} vs ${blocks} Block${blocks === 1 ? '' : 's'} → ${dmg} damage!`
          : `${skulls} Skull${skulls === 1 ? '' : 's'} blocked (${blocks} Black Shield${blocks === 1 ? '' : 's'})`;

      setLastDice({
        id: ++nextIdRef.current,
        label: `Attack vs ${monster.name}`,
        actorName: activeHero.name,
        kind: 'attack',
        combatDice: atkRoll,
        summary,
      });

      const slain = monster.body - dmg <= 0;
      addLog(
        slain
          ? `${activeHero.name} struck ${monster.name} for ${dmg} damage and slew it!`
          : `${activeHero.name} attacked ${monster.name} (${summary})`,
        dmg > 0 ? 'combat' : 'info'
      );

      evaluateVictoryDefeat(nextHeroes, nextMonsters, companion);
    },
    [activeHero, monsters, heroes, companion, addLog, evaluateVictoryDefeat]
  );

  // Cast selected spell on Hero, Monster, or Self
  const castSpellOnTarget = useCallback(
    (spell: SpellDef, targetHero?: Hero, targetMonster?: Monster) => {
      if (!activeHero || activeHero.hasActed) return;
      soundFX.spellCast();

      let nextHeroes = heroes.map((h) =>
        h.id === activeHero.id
          ? {
              ...h,
              hasActed: true,
              usedSpells: [...h.usedSpells, spell.id],
              movementLeft:
                spell.effect === 'swift_wind'
                  ? h.movementLeft + 4
                  : h.movementLeft,
              buffs:
                spell.effect === 'veil_of_mist'
                  ? { ...h.buffs, veilOfMist: true }
                  : h.buffs,
            }
          : h
      );

      let nextMonsters = monsters;

      if (spell.targetType === 'ally' && targetHero) {
        if (spell.healAmount) {
          nextHeroes = nextHeroes.map((h) =>
            h.id === targetHero.id
              ? { ...h, body: Math.min(h.maxBody, h.body + spell.healAmount!) }
              : h
          );
          addLog(
            `${activeHero.name} cast ${spell.name} on ${targetHero.name}, restoring ${spell.healAmount} Body Points!`,
            'treasure'
          );
        } else if (spell.effect === 'rock_skin') {
          nextHeroes = nextHeroes.map((h) =>
            h.id === targetHero.id
              ? { ...h, buffs: { ...h.buffs, rockSkin: true } }
              : h
          );
          addLog(
            `${activeHero.name} cast Rock Skin on ${targetHero.name} (+1 Defend Die).`,
            'info'
          );
        } else if (spell.effect === 'courage') {
          nextHeroes = nextHeroes.map((h) =>
            h.id === targetHero.id
              ? { ...h, buffs: { ...h.buffs, courage: true } }
              : h
          );
          addLog(
            `${activeHero.name} cast Courage on ${targetHero.name} (+2 Attack Dice).`,
            'info'
          );
        }
      } else if (spell.targetType === 'enemy' && targetMonster) {
        if (spell.damageDice) {
          const atkRoll = rollCombatDice(spell.damageDice);
          const skulls = atkRoll.filter((f) => f === 'skull').length;
          const defRoll = rollCombatDice(targetMonster.defendDice);
          const blocks = defRoll.filter((f) => f === 'black_shield').length;
          const dmg = Math.max(0, skulls - blocks);
          nextMonsters = monsters.map((m) => {
            if (m.id !== targetMonster.id) return m;
            const nb = Math.max(0, m.body - dmg);
            return { ...m, body: nb, alive: nb > 0 };
          });
          setLastDice({
            id: ++nextIdRef.current,
            label: `${spell.name} vs ${targetMonster.name}`,
            actorName: activeHero.name,
            kind: 'attack',
            combatDice: atkRoll,
            summary: `${skulls} Skulls vs ${blocks} Blocks → ${dmg} damage`,
          });
          addLog(
            `${activeHero.name} cast ${spell.name} at ${targetMonster.name} for ${dmg} damage!`,
            'combat'
          );
        } else if (spell.effect === 'sleep') {
          nextMonsters = monsters.map((m) =>
            m.id === targetMonster.id ? { ...m, asleep: true } : m
          );
          addLog(
            `${activeHero.name} cast ${spell.name}: ${targetMonster.name} is incapacitated!`,
            'info'
          );
        }
      } else if (spell.targetType === 'self') {
        addLog(`${activeHero.name} cast ${spell.name}!`, 'info');
      }

      setHeroes(nextHeroes);
      setMonsters(nextMonsters);
      setPendingSpell(null);
      setActionMode('default');
      evaluateVictoryDefeat(nextHeroes, nextMonsters, companion);
    },
    [activeHero, heroes, monsters, companion, addLog, evaluateVictoryDefeat]
  );

  const handleSelectSpell = (spell: SpellDef) => {
    setShowSpellModal(false);
    if (spell.targetType === 'self') {
      castSpellOnTarget(spell);
      return;
    }
    setPendingSpell(spell);
    setActionMode('spell_target');
    addLog(`Select a visible ${spell.targetType === 'enemy' ? 'monster' : 'Hero'} for ${spell.name}.`, 'info');
  };

  const handleMonsterClick = useCallback(
    (monsterId: string) => {
      const m = monsters.find((mm) => mm.id === monsterId);
      if (!m || !m.alive || !m.revealed) return;

      if (actionMode === 'spell_target' && pendingSpell?.targetType === 'enemy') {
        if (!validSpellTargetIds.includes(m.id)) {
          addLog(`${m.name} is not in line of sight.`, 'info');
          return;
        }
        castSpellOnTarget(pendingSpell, undefined, m);
        return;
      }

      executeHeroAttack(m);
    },
    [monsters, actionMode, pendingSpell, validSpellTargetIds, castSpellOnTarget, executeHeroAttack, addLog]
  );

  const handleHeroClick = useCallback(
    (heroId: string) => {
      const h = heroes.find((hh) => hh.id === heroId);
      if (!h || !h.alive) return;

      if (actionMode === 'spell_target' && pendingSpell?.targetType === 'ally') {
        if (!validSpellTargetIds.includes(h.id)) {
          addLog(`${h.name} is not in line of sight.`, 'info');
          return;
        }
        castSpellOnTarget(pendingSpell, h);
        return;
      }

      if (turnPhase === 'HERO_TURN' && !isAnimatingMove) {
        setActiveHeroId(h.id);
        setActionMode('default');
        setPendingSpell(null);
      }
    },
    [heroes, actionMode, pendingSpell, validSpellTargetIds, castSpellOnTarget, turnPhase, isAnimatingMove, addLog]
  );

  // Open chest or Search for Treasure
  const openChest = useCallback(
    (chest: Chest) => {
      if (!activeHero || activeHero.hasActed || chest.opened) return;
      soundFX.chestOpen();
      setChests((prev) => prev.map((c) => (c.id === chest.id ? { ...c, opened: true } : c)));

      let nextHeroes = heroes.map((h) => {
        if (h.id !== activeHero.id) return h;
        const dmg = chest.trapDamage ?? 0;
        const nb = Math.max(0, h.body - dmg);
        return {
          ...h,
          hasActed: true,
          gold: h.gold + chest.gold,
          potions: h.potions + (chest.potion ? 1 : 0),
          body: nb,
          alive: nb > 0,
          hasObjectiveItem: h.hasObjectiveItem || Boolean(chest.objectiveItem),
        };
      });
      setHeroes(nextHeroes);

      const extras = [
        `${chest.gold} Gold`,
        chest.potion ? 'Potion of Healing' : null,
        chest.objectiveItem ? chest.objectiveItem : null,
      ]
        .filter(Boolean)
        .join(' + ');

      addLog(
        `${activeHero.name} opened the chest and found ${extras}${
          chest.trapDamage ? ' (triggered a needle trap for 1 damage!)' : '!'
        }`,
        chest.trapDamage ? 'danger' : 'treasure'
      );

      evaluateVictoryDefeat(nextHeroes, monsters, companion);
    },
    [activeHero, heroes, monsters, companion, addLog, evaluateVictoryDefeat]
  );

  const handleChestClick = useCallback(
    (chestId: string) => {
      if (turnPhase !== 'HERO_TURN' || !activeHero || activeHero.hasActed) return;
      const chest = chests.find((c) => c.id === chestId);
      if (!chest || chest.opened || !chest.revealed) return;
      const dist = Math.abs(chest.x - activeHero.x) + Math.abs(chest.y - activeHero.y);
      if (dist > 1) {
        addLog(`Move ${activeHero.name} adjacent to the chest or use Search Treasure inside the room.`, 'info');
        return;
      }
      openChest(chest);
    },
    [turnPhase, activeHero, chests, openChest, addLog]
  );

  const handleSearchTreasure = useCallback(() => {
    if (turnPhase !== 'HERO_TURN' || !activeHero || !activeHero.alive || activeHero.hasActed) return;
    const roomId = getRoomAt(activeHero.x, activeHero.y);
    if (roomId <= 0) {
      addLog('You can only search for treasure inside a room (not in a corridor).', 'info');
      return;
    }

    const enemiesInRoom = monsters.some(
      (m) => m.alive && m.revealed && getRoomAt(m.x, m.y) === roomId
    );
    if (enemiesInRoom) {
      addLog('Defeat all monsters in this room before searching for treasure!', 'danger');
      return;
    }

    // Check unopened chest in room first
    const roomChest = chests.find((c) => c.roomId === roomId && !c.opened);
    if (roomChest) {
      openChest(roomChest);
      return;
    }

    if (searchedRooms.includes(roomId)) {
      addLog(`${getRoomName(roomId)} has already been thoroughly searched.`, 'info');
      return;
    }

    setSearchedRooms((prev) => [...prev, roomId]);
    const card = drawTreasureCard();

    let nextHeroes = heroes.map((h) => {
      if (h.id !== activeHero.id) return h;
      const nb = Math.max(0, h.body - (card.damage ?? 0));
      return {
        ...h,
        hasActed: true,
        gold: h.gold + (card.gold ?? 0),
        potions: h.potions + (card.potion ?? 0),
        body: nb,
        alive: nb > 0,
      };
    });
    setHeroes(nextHeroes);

    if (card.wanderingMonster) {
      // Spawn wandering Orc on an adjacent open square
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      const spawn = dirs
        .map(([dx, dy]) => ({ x: activeHero.x + dx, y: activeHero.y + dy }))
        .find(
          (pos) =>
            inBounds(pos.x, pos.y) &&
            getRoomAt(pos.x, pos.y) === roomId &&
            !heroes.some((h) => h.alive && h.x === pos.x && h.y === pos.y) &&
            !monsters.some((m) => m.alive && m.x === pos.x && m.y === pos.y)
        );
      if (spawn) {
        const s = MONSTER_STATS[card.wanderingMonster];
        const newMonster: Monster = {
          id: `wandering_${++nextIdRef.current}`,
          name: `Wandering ${s.label}`,
          type: card.wanderingMonster,
          x: spawn.x,
          y: spawn.y,
          body: s.body,
          maxBody: s.body,
          mind: s.mind,
          attackDice: s.attackDice,
          defendDice: s.defendDice,
          moveRange: s.moveRange,
          revealed: true,
          asleep: false,
          alive: true,
        };
        setMonsters((prev) => [...prev, newMonster]);
      }
      soundFX.trapSpring();
      addLog(`Treasure Card — ${card.title}: ${card.description}`, 'danger');
    } else if (card.damage) {
      soundFX.trapSpring();
      addLog(`Treasure Card — ${card.title}: ${card.description}`, 'danger');
    } else {
      soundFX.chestOpen();
      addLog(`Treasure Card — ${card.title}: ${card.description}`, 'treasure');
    }

    evaluateVictoryDefeat(nextHeroes, monsters, companion);
  }, [
    turnPhase,
    activeHero,
    monsters,
    chests,
    searchedRooms,
    heroes,
    companion,
    openChest,
    addLog,
    evaluateVictoryDefeat,
  ]);

  // Search for Traps & Secret Doors
  const handleSearchTraps = useCallback(() => {
    if (turnPhase !== 'HERO_TURN' || !activeHero || !activeHero.alive || activeHero.hasActed) return;
    const roomId = getRoomAt(activeHero.x, activeHero.y);
    const enemiesNearby = monsters.some(
      (m) =>
        m.alive &&
        m.revealed &&
        hasLineOfSight(activeHero.x, activeHero.y, m.x, m.y, doors)
    );
    if (enemiesNearby) {
      addLog('Cannot search for traps while visible monsters are present!', 'danger');
      return;
    }

    let foundCount = 0;
    const nextTraps = traps.map((t) => {
      const sameRoom = roomId > 0 && getRoomAt(t.x, t.y) === roomId;
      const inLos =
        roomId === 0 &&
        hasLineOfSight(activeHero.x, activeHero.y, t.x, t.y, doors) &&
        Math.hypot(t.x - activeHero.x, t.y - activeHero.y) <= 8;
      if (!t.discovered && (sameRoom || inLos)) {
        foundCount++;
        return {
          ...t,
          discovered: true,
          disarmed: activeHero.heroClass === 'dwarf' ? true : t.disarmed,
        };
      }
      return t;
    });

    const nextDoors = doors.map((d) => {
      if (!d.isSecret || d.discovered) return d;
      const touchesRoom =
        roomId > 0 && (getRoomAt(d.x1, d.y1) === roomId || getRoomAt(d.x2, d.y2) === roomId);
      const near =
        Math.abs(activeHero.x - d.x1) + Math.abs(activeHero.y - d.y1) <= 5;
      if (touchesRoom || near) {
        foundCount++;
        return { ...d, discovered: true };
      }
      return d;
    });

    setTraps(nextTraps);
    setDoors(nextDoors);
    setHeroes((prev) =>
      prev.map((h) => (h.id === activeHero.id ? { ...h, hasActed: true } : h))
    );

    if (foundCount > 0) {
      soundFX.chestOpen();
      addLog(
        `${activeHero.name} uncovered ${foundCount} hidden trap/secret door${
          foundCount > 1 ? 's' : ''
        }!`,
        'treasure'
      );
    } else {
      addLog(`${activeHero.name} searched the area and found no hidden traps or secret doors.`, 'info');
    }
  }, [turnPhase, activeHero, monsters, doors, traps, addLog]);

  // Use Potion of Healing
  const handleUsePotion = useCallback(() => {
    if (turnPhase !== 'HERO_TURN' || !activeHero || !activeHero.alive || activeHero.potions <= 0) {
      return;
    }
    if (activeHero.body >= activeHero.maxBody) {
      addLog(`${activeHero.name} is already at full Body Points.`, 'info');
      return;
    }
    soundFX.spellCast();
    setHeroes((prev) =>
      prev.map((h) =>
        h.id === activeHero.id
          ? {
              ...h,
              potions: h.potions - 1,
              body: Math.min(h.maxBody, h.body + 4),
            }
          : h
      )
    );
    addLog(`${activeHero.name} drank a Healing Potion and restored up to 4 Body Points!`, 'treasure');
  }, [turnPhase, activeHero, addLog]);

  // Run Zargon (AI) Turn sequentially
  const runZargonTurn = useCallback(
    async (
      currHeroes: Hero[],
      currMonsters: Monster[],
      currDoors: Door[],
      currFurniture: Furniture[],
      currCompanion: Companion | null
    ) => {
      setTurnPhase('ZARGON_TURN');
      const activeMonsters = currMonsters.filter((m) => m.alive && m.revealed);
      if (activeMonsters.length === 0) {
        // Skip straight to next Hero round
        setTurnNumber((t) => t + 1);
        setHeroes(
          currHeroes.map((h) => ({
            ...h,
            hasMoved: false,
            hasActed: false,
            movementRolled: null,
            movementLeft: 0,
            buffs: { ...h.buffs, veilOfMist: false },
          }))
        );
        const firstAlive = currHeroes.find((h) => h.alive);
        if (firstAlive) setActiveHeroId(firstAlive.id);
        setTurnPhase('HERO_TURN');
        return;
      }

      addLog(`Zargon’s Turn — ${activeMonsters.length} revealed monster(s) act.`, 'danger');
      let workingHeroes = currHeroes;
      let workingMonsters = currMonsters;

      for (const m of activeMonsters) {
        const liveM = workingMonsters.find((mm) => mm.id === m.id);
        if (!liveM || !liveM.alive) continue;
        if (liveM.asleep) {
          workingMonsters = workingMonsters.map((mm) =>
            mm.id === liveM.id ? { ...mm, asleep: false } : mm
          );
          setMonsters(workingMonsters);
          addLog(`${liveM.name} shakes off its slumber.`, 'info');
          await new Promise((r) => setTimeout(r, 260));
          continue;
        }

        // Find nearest alive hero
        const aliveHeroes = workingHeroes.filter((h) => h.alive && !h.escaped);
        if (aliveHeroes.length === 0) break;

        let targetHero: Hero | null = null;
        let bestPath: Array<{ x: number; y: number }> | null = null;

        for (const h of aliveHeroes) {
          const dist = Math.abs(h.x - liveM.x) + Math.abs(h.y - liveM.y);
          if (dist === 1) {
            targetHero = h;
            bestPath = [];
            break;
          }
          const path = findShortestPath(
            liveM.x,
            liveM.y,
            h.x,
            h.y,
            currDoors,
            currFurniture,
            workingHeroes,
            workingMonsters,
            false
          );
          if (path && (!bestPath || path.length < bestPath.length)) {
            bestPath = path;
            targetHero = h;
          }
        }

        if (!targetHero || !bestPath) continue;

        // Move up to moveRange steps toward target (stopping 1 square short of targetHero)
        if (bestPath.length > 1) {
          const moveSteps = bestPath.slice(0, Math.min(liveM.moveRange, bestPath.length - 1));
          if (moveSteps.length > 0) {
            const dest = moveSteps[moveSteps.length - 1];
            soundFX.step();
            workingMonsters = workingMonsters.map((mm) =>
              mm.id === liveM.id ? { ...mm, x: dest.x, y: dest.y } : mm
            );
            setMonsters(workingMonsters);
            await new Promise((r) => setTimeout(r, 340));
          }
        }

        // Check if adjacent now and attack
        const updatedM = workingMonsters.find((mm) => mm.id === liveM.id)!;
        const finalDist = Math.abs(targetHero.x - updatedM.x) + Math.abs(targetHero.y - updatedM.y);
        if (finalDist === 1) {
          soundFX.diceRoll();
          const atkRoll = rollCombatDice(updatedM.attackDice);
          const skulls = atkRoll.filter((f) => f === 'skull').length;
          const totalDefDice = targetHero.defendDice + (targetHero.buffs.rockSkin ? 1 : 0);
          const defRoll = rollCombatDice(totalDefDice);
          const blocks = defRoll.filter((f) => f === 'white_shield').length;
          const dmg = Math.max(0, skulls - blocks);

          if (dmg > 0) soundFX.swordHit();
          else soundFX.shieldBlock();

          workingHeroes = workingHeroes.map((h) => {
            if (h.id !== targetHero!.id) return h;
            const nb = Math.max(0, h.body - dmg);
            return {
              ...h,
              body: nb,
              alive: nb > 0,
              buffs: dmg > 0 ? { ...h.buffs, rockSkin: false } : h.buffs,
            };
          });
          setHeroes(workingHeroes);

          setLastDice({
            id: ++nextIdRef.current,
            label: `Defend vs ${updatedM.name}`,
            actorName: targetHero.name,
            kind: 'defend',
            combatDice: defRoll,
            summary:
              dmg > 0
                ? `${skulls} Skull${skulls === 1 ? '' : 's'} vs ${blocks} Shield${blocks === 1 ? '' : 's'} → ${dmg} damage`
                : `Blocked all ${skulls} Skull${skulls === 1 ? '' : 's'}!`,
          });

          addLog(
            dmg > 0
              ? `${updatedM.name} struck ${targetHero.name} for ${dmg} damage!`
              : `${targetHero.name} parried ${updatedM.name}'s attack!`,
            dmg > 0 ? 'danger' : 'info'
          );

          await new Promise((r) => setTimeout(r, 420));

          if (workingHeroes.every((h) => !h.alive)) {
            evaluateVictoryDefeat(workingHeroes, workingMonsters, currCompanion);
            return;
          }
        }
      }

      // Reset Heroes for next round
      const resetHeroes = workingHeroes.map((h) => ({
        ...h,
        hasMoved: false,
        hasActed: false,
        movementRolled: null,
        movementLeft: 0,
        buffs: { ...h.buffs, veilOfMist: false },
      }));
      setHeroes(resetHeroes);
      setTurnNumber((t) => t + 1);
      const nextFirst = resetHeroes.find((h) => h.alive);
      if (nextFirst) setActiveHeroId(nextFirst.id);
      setActionMode('default');
      setTurnPhase('HERO_TURN');
    },
    [addLog, evaluateVictoryDefeat]
  );

  // End active Hero's turn -> switch to next unfinished hero or Zargon turn
  const handleEndHeroTurn = useCallback(() => {
    if (turnPhase !== 'HERO_TURN' || isAnimatingMove) return;

    const updatedHeroes = heroes.map((h) =>
      h.id === activeHero.id ? { ...h, hasMoved: true, hasActed: true, movementLeft: 0 } : h
    );
    setHeroes(updatedHeroes);
    setActionMode('default');
    setPendingSpell(null);

    const remaining = updatedHeroes.find((h) => h.alive && (!h.hasMoved || !h.hasActed));
    if (remaining) {
      setActiveHeroId(remaining.id);
    } else {
      runZargonTurn(updatedHeroes, monsters, doors, furniture, companion);
    }
  }, [turnPhase, isAnimatingMove, heroes, activeHero, monsters, doors, furniture, companion, runZargonTurn]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showSpellModal || showQuestModal || showRulesModal) {
        if (e.key === 'Escape') {
          setShowSpellModal(false);
          setShowQuestModal(false);
          setShowRulesModal(false);
        }
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'r' || e.key === 'R') {
        handleRollMovement();
      } else if (e.key === 'e' || e.key === 'E') {
        handleEndHeroTurn();
      } else if (e.key >= '1' && e.key <= '4') {
        const idx = Number(e.key) - 1;
        const h = heroes[idx];
        if (h && h.alive && turnPhase === 'HERO_TURN') {
          setActiveHeroId(h.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showSpellModal,
    showQuestModal,
    showRulesModal,
    handleRollMovement,
    handleEndHeroTurn,
    heroes,
    turnPhase,
  ]);

  const toggleMute = () => {
    soundFX.muted = !muted;
    setMuted(!muted);
  };

  const selectCamera = (preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraNonce((n) => n + 1);
  };

  const canRollMove =
    turnPhase === 'HERO_TURN' &&
    activeHero?.alive &&
    !activeHero.hasMoved &&
    activeHero.movementRolled === null;

  const canAct =
    turnPhase === 'HERO_TURN' && activeHero?.alive && !activeHero.hasActed && !isAnimatingMove;

  const availableSpells = activeHero?.spells.filter((s) => !activeHero.usedSpells.includes(s.id)) ?? [];

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0d0c0b] select-none">
      {/* 1. Full-Viewport 3D Three.js Dungeon Board */}
      <HeroQuestViewport
        questId={quest.id}
        stairway={quest.stairway}
        heroes={heroes}
        activeHeroId={activeHeroId}
        monsters={monsters}
        doors={doors}
        chests={chests}
        furniture={furniture}
        traps={traps}
        companion={companion}
        revealedRooms={revealedRooms}
        reachablePaths={reachablePaths}
        actionMode={actionMode}
        validAttackTargetIds={validAttackTargetIds}
        validSpellTargetIds={validSpellTargetIds}
        validDoorIds={validDoorIds}
        cameraPreset={cameraPreset}
        cameraNonce={cameraNonce}
        onTileClick={handleTileClick}
        onDoorClick={handleDoorClick}
        onMonsterClick={handleMonsterClick}
        onHeroClick={handleHeroClick}
        onChestClick={handleChestClick}
      />

      {/* 2. Top Bar (Minimal 1-Row Header) */}
      <header className="pointer-events-none absolute top-0 left-0 right-0 z-20 flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="pointer-events-auto flex items-center gap-4 border border-[#3c3226] bg-[#15120f]/95 px-4 py-2 shadow-lg">
          <span className="font-display text-base font-bold tracking-wide text-[#e5c99b] whitespace-nowrap shrink-0">
            HeroQuest 3D
          </span>
          <span className="hidden text-xs text-[#8e806b] sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden text-xs font-medium text-[#cfc3b0] sm:inline whitespace-nowrap">
            {quest.title} · Turn <span className="font-mono-nums">{turnNumber}</span>
          </span>
        </div>

        {/* Center Hero Roster Quick Switcher */}
        <div className="pointer-events-auto hidden items-center gap-1.5 border border-[#3c3226] bg-[#15120f]/95 p-1 shadow-lg lg:flex">
          {heroes.map((h) => {
            const isSelected = h.id === activeHeroId && turnPhase === 'HERO_TURN';
            return (
              <button
                key={h.id}
                onClick={() => h.alive && turnPhase === 'HERO_TURN' && setActiveHeroId(h.id)}
                disabled={!h.alive}
                className={`flex items-center gap-2 px-3 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
                  !h.alive
                    ? 'cursor-not-allowed text-[#6a5f50] line-through opacity-55'
                    : isSelected
                    ? 'bg-[#8f2424] font-semibold text-white'
                    : 'text-[#cfc3b0] hover:bg-[#241e18] hover:text-white'
                }`}
              >
                <span>{h.name}</span>
                <span className="font-mono-nums text-[11px] opacity-85">
                  {h.body}/{h.maxBody} HP
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => setShowLogPanel((s) => !s)}
            className="flex items-center gap-1.5 border border-[#3c3226] bg-[#15120f]/95 px-3 py-2 text-xs font-medium text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white whitespace-nowrap shrink-0"
          >
            <Eye className="h-3.5 w-3.5 text-[#c9a66b]" />
            <span className="hidden sm:inline">Chronicle</span>
          </button>
          <button
            onClick={() => setShowQuestModal(true)}
            className="flex items-center gap-1.5 border border-[#3c3226] bg-[#15120f]/95 px-3 py-2 text-xs font-medium text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white whitespace-nowrap shrink-0"
          >
            <ScrollText className="h-3.5 w-3.5 text-[#c9a66b]" />
            <span>Quests</span>
          </button>
          <button
            onClick={() => setShowRulesModal(true)}
            className="flex items-center gap-1.5 border border-[#3c3226] bg-[#15120f]/95 px-3 py-2 text-xs font-medium text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#c9a66b]" />
            <span className="hidden sm:inline">Rules</span>
          </button>
          <button
            onClick={toggleMute}
            aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
            className="flex h-9 w-9 items-center justify-center border border-[#3c3226] bg-[#15120f]/95 text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white shrink-0"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Optional Toggleable Chronicle Log */}
      {showLogPanel && (
        <aside className="absolute top-16 right-4 z-20 w-80 max-w-[90vw] border border-[#3c3226] bg-[#15120f]/95 p-3 shadow-2xl sm:right-6">
          <div className="flex items-center justify-between border-b border-[#2b241b] pb-2">
            <span className="font-display text-xs font-semibold text-[#e5c99b]">
              Dungeon Chronicle
            </span>
            <span className="text-[11px] text-[#8e806b]">
              {quest.objectiveSummary}
            </span>
          </div>
          <div className="mt-2 max-h-56 space-y-1.5 overflow-y-auto pr-1 text-xs">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className={`leading-snug ${
                  entry.tone === 'danger'
                    ? 'text-[#f87171]'
                    : entry.tone === 'treasure'
                    ? 'text-[#fbbf24]'
                    : entry.tone === 'victory'
                    ? 'text-[#34d399]'
                    : entry.tone === 'combat'
                    ? 'text-[#fca5a5]'
                    : 'text-[#cfc3b0]'
                }`}
              >
                <span className="font-mono-nums mr-1.5 text-[10px] text-[#8a7d6a]">
                  [T{entry.turn}]
                </span>
                {entry.text}
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Spell Targeting Prompt Banner */}
      {actionMode === 'spell_target' && pendingSpell && (
        <div className="absolute top-16 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 border border-[#c9a66b] bg-[#171310]/95 px-4 py-2 text-xs text-[#f4ede2] shadow-xl">
          <span>
            Casting <strong className="text-[#e5c99b]">{pendingSpell.name}</strong> — click a
            highlighted {pendingSpell.targetType === 'enemy' ? 'monster' : 'Hero'} on the board
          </span>
          <button
            onClick={() => {
              setPendingSpell(null);
              setActionMode('default');
            }}
            className="border border-[#4a3d2d] bg-[#26201a] px-2.5 py-1 text-[11px] text-[#cfc3b0] hover:text-white"
          >
            Cancel
          </button>
        </div>
      )}

      {/* 3. Collapsible Bottom Command Dock (Zero Viewport Occlusion) */}
      <div
        className={`pointer-events-none fixed bottom-4 left-1/2 z-20 w-[min(960px,95vw)] -translate-x-1/2 transition-transform duration-200 ease-out ${
          dockCollapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center">
          <button
            onClick={() => setDockCollapsed((c) => !c)}
            className="pointer-events-auto flex items-center gap-1.5 border border-b-0 border-[#3c3226] bg-[#15120f]/95 px-4 py-1.5 text-[11px] font-medium text-[#cfc3b0] hover:text-white"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5 text-[#c9a66b]" />
                <span>Show Controls (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-[#c9a66b]" />
                <span>Hide Controls (H)</span>
              </>
            )}
          </button>
        </div>

        <div className="pointer-events-auto border border-[#3c3226] bg-[#15120f]/95 p-3.5 shadow-2xl">
          {/* Top Strip inside Dock: Active Hero Stats & Dice Tray */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2b241b] pb-2.5">
            {activeHero && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                <span className="font-display text-sm font-bold text-[#e5c99b]">
                  {turnPhase === 'ZARGON_TURN' ? 'Zargon’s Turn' : activeHero.name}
                </span>
                <span className="flex items-center gap-1 text-[#cfc3b0] font-mono-nums">
                  <Heart className="h-3.5 w-3.5 text-[#ef4444]" />
                  {activeHero.body}/{activeHero.maxBody} Body
                </span>
                <span className="flex items-center gap-1 text-[#cfc3b0] font-mono-nums">
                  <Sword className="h-3.5 w-3.5 text-[#d4c8b4]" />
                  {activeHero.attackDice + (activeHero.buffs.courage ? 2 : 0)} Atk
                </span>
                <span className="flex items-center gap-1 text-[#cfc3b0] font-mono-nums">
                  <Shield className="h-3.5 w-3.5 text-[#60a5fa]" />
                  {activeHero.defendDice + (activeHero.buffs.rockSkin ? 1 : 0)} Def
                </span>
                <span className="flex items-center gap-1 text-[#fbbf24] font-mono-nums">
                  <Coins className="h-3.5 w-3.5" />
                  {activeHero.gold} Gold
                </span>
                {activeHero.movementLeft > 0 && (
                  <span className="flex items-center gap-1 text-[#34d399] font-mono-nums font-semibold">
                    <Footprints className="h-3.5 w-3.5" />
                    {activeHero.movementLeft} Steps
                  </span>
                )}
              </div>
            )}

            <CombatDiceDisplay event={lastDice} />
          </div>

          {/* Bottom Strip inside Dock: Actions & Camera Presets */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={handleRollMovement}
                disabled={!canRollMove}
                className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  canRollMove
                    ? 'border-[#c9a66b] bg-[#8f2424] text-white hover:bg-[#a62c2c]'
                    : 'cursor-not-allowed border-[#2b241b] bg-[#1c1814] text-[#6d6253]'
                }`}
              >
                <Dices className="h-3.5 w-3.5" />
                <span>Roll Move (R)</span>
              </button>

              <button
                onClick={() => {
                  if (validAttackTargetIds.length === 1) {
                    const m = monsters.find((mm) => mm.id === validAttackTargetIds[0]);
                    if (m) executeHeroAttack(m);
                  } else {
                    setActionMode('attack');
                    addLog('Click an adjacent monster on the board to strike it.', 'info');
                  }
                }}
                disabled={!canAct || validAttackTargetIds.length === 0}
                className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  canAct && validAttackTargetIds.length > 0
                    ? 'border-[#7f1d1d] bg-[#2a1616] text-[#fca5a5] hover:border-[#ef4444] hover:text-white'
                    : 'cursor-not-allowed border-[#2b241b] bg-[#1c1814] text-[#6d6253]'
                }`}
              >
                <Sword className="h-3.5 w-3.5" />
                <span>Attack</span>
              </button>

              {activeHero?.spells.length > 0 && (
                <button
                  onClick={() => setShowSpellModal(true)}
                  disabled={!canAct || availableSpells.length === 0}
                  className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    canAct && availableSpells.length > 0
                      ? 'border-[#3b82f6]/50 bg-[#151e2e] text-[#93c5fd] hover:border-[#60a5fa] hover:text-white'
                      : 'cursor-not-allowed border-[#2b241b] bg-[#1c1814] text-[#6d6253]'
                  }`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Cast Spell ({availableSpells.length})</span>
                </button>
              )}

              <button
                onClick={() => {
                  if (validDoorIds.length === 1) {
                    handleDoorClick(validDoorIds[0]);
                  } else {
                    setActionMode('open_door');
                    addLog('Click an adjacent closed door on the board to open it.', 'info');
                  }
                }}
                disabled={turnPhase !== 'HERO_TURN' || validDoorIds.length === 0}
                className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  turnPhase === 'HERO_TURN' && validDoorIds.length > 0
                    ? 'border-[#c9a66b]/60 bg-[#261f16] text-[#e5c99b] hover:border-[#c9a66b] hover:text-white'
                    : 'cursor-not-allowed border-[#2b241b] bg-[#1c1814] text-[#6d6253]'
                }`}
              >
                <DoorOpen className="h-3.5 w-3.5" />
                <span>Open Door</span>
              </button>

              <button
                onClick={handleSearchTreasure}
                disabled={!canAct}
                className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  canAct
                    ? 'border-[#3c3226] bg-[#211b15] text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white'
                    : 'cursor-not-allowed border-[#2b241b] bg-[#1c1814] text-[#6d6253]'
                }`}
              >
                <Coins className="h-3.5 w-3.5 text-[#fbbf24]" />
                <span>Search Treasure</span>
              </button>

              <button
                onClick={handleSearchTraps}
                disabled={!canAct}
                className={`flex items-center gap-1.5 border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  canAct
                    ? 'border-[#3c3226] bg-[#211b15] text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white'
                    : 'cursor-not-allowed border-[#2b241b] bg-[#1c1814] text-[#6d6253]'
                }`}
              >
                <Search className="h-3.5 w-3.5 text-[#a89b86]" />
                <span>Search Traps</span>
              </button>

              {activeHero?.potions > 0 && (
                <button
                  onClick={handleUsePotion}
                  disabled={turnPhase !== 'HERO_TURN'}
                  className="flex items-center gap-1.5 border border-[#7f1d1d] bg-[#281515] px-3 py-2 text-xs font-medium text-[#fca5a5] hover:border-[#ef4444] hover:text-white whitespace-nowrap shrink-0"
                >
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>Drink Potion ({activeHero.potions})</span>
                </button>
              )}

              <button
                onClick={handleEndHeroTurn}
                disabled={turnPhase !== 'HERO_TURN' || isAnimatingMove}
                className={`border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  turnPhase === 'HERO_TURN' && !isAnimatingMove
                    ? 'border-[#574936] bg-[#2a2219] text-[#f4ede2] hover:border-[#c9a66b]'
                    : 'cursor-not-allowed border-[#2b241b] bg-[#1c1814] text-[#6d6253]'
                }`}
              >
                End Turn (E)
              </button>
            </div>

            {/* Camera View Presets */}
            <div className="flex items-center gap-1 border border-[#2b241b] bg-[#100e0c] p-0.5">
              {(
                [
                  ['tabletop', 'Tabletop'],
                  ['isometric', 'Iso'],
                  ['topdown', 'Top'],
                  ['follow', 'Hero'],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  onClick={() => selectCamera(preset)}
                  className={`px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    cameraPreset === preset
                      ? 'bg-[#362c21] text-[#e5c99b]'
                      : 'text-[#8e806b] hover:text-[#cfc3b0]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showSpellModal && activeHero && (
        <SpellModal
          hero={activeHero}
          onSelectSpell={handleSelectSpell}
          onClose={() => setShowSpellModal(false)}
        />
      )}

      {showQuestModal && (
        <QuestModal
          activeQuestId={quest.id}
          completedQuestIds={completedQuestIds}
          onSelectQuest={startQuest}
          onClose={() => setShowQuestModal(false)}
        />
      )}

      {showRulesModal && <RulesModal onClose={() => setShowRulesModal(false)} />}

      {/* Victory / Defeat Overlay */}
      {(turnPhase === 'QUEST_WON' || turnPhase === 'QUEST_LOST') && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md border border-[#c9a66b] bg-[#171310] p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#e5c99b]">
              {turnPhase === 'QUEST_WON' ? 'Quest Completed' : 'The Heroes Have Fallen'}
            </h2>
            <p className="mt-2 text-sm text-[#cfc3b0]">
              {turnPhase === 'QUEST_WON'
                ? `You triumphed in ${quest.title} across ${turnNumber} turns and amassed ${heroes.reduce(
                    (s, h) => s + h.gold,
                    0
                  )} Gold!`
                : 'Zargon’s minions overwhelmed the party. Regroup and enter the dungeon anew.'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                onClick={() => startQuest(quest)}
                className="flex items-center gap-2 border border-[#c9a66b] bg-[#8f2424] px-4 py-2 text-xs font-semibold text-white hover:bg-[#a62c2c]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Play Again</span>
              </button>
              <button
                onClick={() => setShowQuestModal(true)}
                className="border border-[#4a3d2d] bg-[#221c16] px-4 py-2 text-xs font-medium text-[#e5c99b] hover:border-[#c9a66b]"
              >
                Choose Next Quest
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
