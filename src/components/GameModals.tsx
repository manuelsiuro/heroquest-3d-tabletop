import { BookOpen, Compass, ScrollText, Shield, Sparkles, Sword, X } from 'lucide-react';
import { QUESTS } from '../game/quests';
import { Hero, QuestDefinition, SpellDef } from '../game/types';

export function SpellModal({
  hero,
  onSelectSpell,
  onClose,
}: {
  hero: Hero;
  onSelectSpell: (spell: SpellDef) => void;
  onClose: () => void;
}) {
  const available = hero.spells.filter((s) => !hero.usedSpells.includes(s.id));

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl border border-[#4a3d2d] bg-[#171310] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2e261d] pb-3">
          <div>
            <h2 className="font-display text-lg font-bold text-[#e5c99b]">
              {hero.name} Spellbook
            </h2>
            <p className="text-xs text-[#a89b86]">
              Each spell may be cast once per quest ({available.length} remaining)
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center border border-[#3c3226] bg-[#221c17] text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white"
            aria-label="Close Spellbook"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid max-h-[60vh] grid-cols-1 gap-2.5 overflow-y-auto sm:grid-cols-2">
          {hero.spells.map((spell) => {
            const used = hero.usedSpells.includes(spell.id);
            return (
              <button
                key={spell.id}
                disabled={used}
                onClick={() => onSelectSpell(spell)}
                className={`flex flex-col items-start border p-3 text-left transition-colors ${
                  used
                    ? 'cursor-not-allowed border-[#262018] bg-[#120f0d] opacity-45'
                    : 'border-[#3c3226] bg-[#201a15] hover:border-[#c9a66b] hover:bg-[#2a221b]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-[#f4ede2]">
                    {spell.name}
                  </span>
                  <span className="text-[11px] font-medium text-[#c9a66b]">
                    {spell.element}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#b8ab99]">
                  {spell.description}
                </p>
                <span className="mt-2 text-[11px] font-medium text-[#8a7d6a]">
                  {used ? 'Cast Already' : 'Select Spell'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function QuestModal({
  activeQuestId,
  completedQuestIds,
  onSelectQuest,
  onClose,
}: {
  activeQuestId: string;
  completedQuestIds: string[];
  onSelectQuest: (quest: QuestDefinition) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl border border-[#4a3d2d] bg-[#171310] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2e261d] pb-3">
          <div className="flex items-center gap-2.5">
            <ScrollText className="h-5 w-5 text-[#c9a66b]" />
            <h2 className="font-display text-lg font-bold text-[#e5c99b]">
              Quest Book
            </h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center border border-[#3c3226] bg-[#221c17] text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white"
            aria-label="Close Quest Book"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {QUESTS.map((q) => {
            const isCurrent = q.id === activeQuestId;
            const isCompleted = completedQuestIds.includes(q.id);
            return (
              <div
                key={q.id}
                className={`border p-4 ${
                  isCurrent
                    ? 'border-[#c9a66b] bg-[#221c16]'
                    : 'border-[#342b21] bg-[#1c1713]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#c9a66b]">
                      {q.subtitle}
                      {isCompleted ? ' · Completed' : ''}
                    </div>
                    <h3 className="font-display text-base font-bold text-[#f4ede2]">
                      {q.title}
                    </h3>
                  </div>
                  <button
                    onClick={() => onSelectQuest(q)}
                    className="border border-[#c9a66b] bg-[#8f2424] px-4 py-2 text-xs font-semibold text-white hover:bg-[#a62c2c] whitespace-nowrap shrink-0"
                  >
                    {isCurrent ? 'Restart Quest' : 'Start Quest'}
                  </button>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-[#b8ab99]">
                  {q.briefing}
                </p>
                <div className="mt-2 text-xs font-medium text-[#e5c99b]">
                  Objective: {q.objectiveSummary}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-xl border border-[#4a3d2d] bg-[#171310] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#2e261d] pb-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#c9a66b]" />
            <h2 className="font-display text-lg font-bold text-[#e5c99b]">
              How to Play HeroQuest
            </h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center border border-[#3c3226] bg-[#221c17] text-[#cfc3b0] hover:border-[#c9a66b] hover:text-white"
            aria-label="Close Rules"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-[65vh] space-y-3 overflow-y-auto pr-1 text-xs leading-relaxed text-[#cfc3b0]">
          <div className="flex items-start gap-2.5">
            <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[#c9a66b]" />
            <div>
              <strong className="text-[#f4ede2]">Movement & Exploration:</strong> Click{' '}
              <span className="text-[#e5c99b]">Roll Move</span> to roll 2d6 movement squares.
              Click any highlighted green tile to walk there. Click an adjacent closed door to
              swing it open (free action) and reveal the monsters, chests, and furniture inside.
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Sword className="mt-0.5 h-4 w-4 shrink-0 text-[#c9a66b]" />
            <div>
              <strong className="text-[#f4ede2]">Combat Dice:</strong> Each 6-sided Combat Die has
              3 Skulls, 2 White Shields, and 1 Black Shield. When attacking, Skulls count as hits.
              Heroes defend with White Shields; Monsters defend with Black Shields.
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#c9a66b]" />
            <div>
              <strong className="text-[#f4ede2]">Actions (1 per Turn):</strong> Each Hero may
              Attack an adjacent monster, Cast a Spell (Elf/Wizard), Search for Treasure in a
              monster-free room, or Search for Traps & Secret Doors.
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#c9a66b]" />
            <div>
              <strong className="text-[#f4ede2]">Special Abilities & Controls:</strong> The Dwarf
              automatically disarms adjacent or discovered traps. Drag on the 3D board to orbit,
              scroll to zoom, and press <span className="font-mono-nums text-[#e5c99b]">H</span> to
              hide/show the bottom command dock.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
