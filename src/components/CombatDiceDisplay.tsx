import { CombatDieFace, DiceRollEvent } from '../game/types';

function CombatDieSvg({ face }: { face: CombatDieFace }) {
  if (face === 'skull') {
    return (
      <div
        title="Skull (Hit)"
        className="flex h-8 w-8 items-center justify-center rounded border border-[#7f1d1d] bg-[#f5efe4] text-[#991b1b] shadow-sm"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
          <path d="M12 2a8 8 0 0 0-8 8c0 2.8 1.4 5.2 3.5 6.6V20a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1v-3.4C18.6 15.2 20 12.8 20 10a8 8 0 0 0-8-8Zm-2.5 11.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Zm5 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3ZM10 19v-2h1.5v2H10Zm2.5 0v-2H14v2h-1.5Z" />
        </svg>
      </div>
    );
  }
  if (face === 'white_shield') {
    return (
      <div
        title="Hero Shield (Block)"
        className="flex h-8 w-8 items-center justify-center rounded border border-[#2563eb] bg-[#f5efe4] text-[#1d4ed8] shadow-sm"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
          <path d="M12 2 4 5v6.5c0 5.1 3.4 9.7 8 10.5 4.6-.8 8-5.4 8-10.5V5l-8-3Zm0 3.2 5 1.9v4.4c0 3.5-2.1 6.7-5 7.6-2.9-.9-5-4.1-5-7.6V7.1l5-1.9Z" />
        </svg>
      </div>
    );
  }
  return (
    <div
      title="Monster Shield (Enemy Block)"
      className="flex h-8 w-8 items-center justify-center rounded border border-[#52525b] bg-[#24201c] text-[#d4c8b4] shadow-sm"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
        <path d="M12 2 4 5v6.5c0 5.1 3.4 9.7 8 10.5 4.6-.8 8-5.4 8-10.5V5l-8-3Z" />
      </svg>
    </div>
  );
}

export function CombatDiceDisplay({ event }: { event: DiceRollEvent | null }) {
  if (!event) {
    return (
      <div className="flex items-center gap-2 text-xs text-[#a89b86]">
        <span>Roll movement or engage a foe to cast Combat Dice.</span>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="text-xs font-medium text-[#e5c99b] whitespace-nowrap">
        {event.actorName} · {event.label}
      </div>

      {event.movementDice && (
        <div className="flex items-center gap-1.5">
          {event.movementDice.map((val, idx) => (
            <span
              key={idx}
              className="font-mono-nums flex h-7 w-7 items-center justify-center rounded border border-[#991b1b] bg-[#b91c1c] text-xs font-bold text-white shadow-sm"
            >
              {val}
            </span>
          ))}
        </div>
      )}

      {event.combatDice && (
        <div className="flex items-center gap-1">
          {event.combatDice.map((face, idx) => (
            <CombatDieSvg key={idx} face={face} />
          ))}
        </div>
      )}

      <span className="text-xs text-[#cfc3b0]">{event.summary}</span>
    </div>
  );
}
