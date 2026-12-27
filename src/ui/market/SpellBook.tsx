// Which spells a caster carries: of each school they know, as many as SPELLS_CARRIED, changed for free between quests.
import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { carriedSpells, MANA, SPELLS_CARRIED, spellsOfSchool } from '../../content/spells';
import { setCarriedSpells, type Campaign } from '../../engine/campaign';
import type { HeroClass, School, SpellId } from '../../engine/types';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { SchoolIcon, schoolColor } from '../components/art';
import { Modal } from '../components/Modal';
import { spellDesc } from '../contentText';
import { ManaCost } from '../hud/Mana';
import { Icon } from '../forge/icons';
import { SpellArt } from '../forge/spellArt';

type Change = (c: Campaign) => void;

/** One school: a spell set aside leaves its place open; the choice is kept once it is full again. */
function SchoolChoice({ campaign, who, school, onChange }: { campaign: Campaign; who: HeroClass; school: School; onChange: Change }) {
  const hero = campaign.party.find((h) => h.cls === who)!;
  const [draft, setDraft] = useState<SpellId[] | null>(null);
  const on = draft ?? carriedSpells(hero, school).map((sp) => sp.id);
  const missing = SPELLS_CARRIED - on.length;
  const toggle = (id: SpellId) => {
    audio.play('click');
    const next = on.includes(id) ? on.filter((x) => x !== id) : [...on, id];
    const full = next.length === SPELLS_CARRIED;
    setDraft(full ? null : next);
    if (full) onChange(setCarriedSpells(campaign, who, school, next));
  };
  return (
    <section style={{ '--c': schoolColor(school) } as CSSProperties}>
      <h3 className="mb-1.5 flex items-center gap-2 font-display text-[0.92rem] font-bold text-[#f0dcb4]">
        <SchoolIcon school={school} size={16} />
        <span className="min-w-0 flex-1">
          {t(`hero.${who}.name`)} · {t(`school.${school}`)}
        </span>
        <span className={`f-num ${missing ? 'text-[#ffb05a]' : 'text-[#d9a35a]'}`}>
          {on.length} / {SPELLS_CARRIED}
        </span>
      </h3>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {spellsOfSchool(school).map((sp) => {
          const taken = on.includes(sp.id);
          return (
            <button
              key={sp.id}
              className={`f-choice flex min-h-[3.5rem] items-center gap-2.5 px-2.5 py-2 text-left ${taken ? 'is-on' : missing ? '' : 'opacity-75'}`}
              aria-pressed={taken}
              // (not `disabled`, which dims it: its text is what one chooses by)
              aria-disabled={!taken && !missing}
              onClick={() => (taken || missing) && toggle(sp.id)}
            >
              <SpellArt id={sp.id} size={40} className={taken ? '' : '[&>img]:opacity-60'} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2 font-display text-[0.85rem] font-bold">
                  {t(`spell.${sp.id}.name`)} <ManaCost n={sp.mana} />
                </span>
                <span className="block text-[0.8rem] leading-snug text-[#cdbb98]">{spellDesc(sp.id)}</span>
              </span>
              {taken && <Icon name="check" size={15} className="shrink-0 text-[#ffcf8a]" />}
            </button>
          );
        })}
      </div>
      <p className="mt-1 text-[0.8rem] text-[#ffb05a]" role="status">
        {missing > 0 && t('spells.short', { n: missing })}
      </p>
    </section>
  );
}

/** The button that opens the spell book (`icon`: its picture only). */
export function SpellBookButton({ campaign, onChange, icon, className = '' }: { campaign: Campaign; onChange: Change; icon?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const label = t('spells.choose');
  return (
    <>
      <button className={`f-btn ${icon ? 'f-btn-icon' : ''} ${className}`} onClick={() => setOpen(true)} aria-label={label} title={label}>
        <Icon name="rune" size={18} />
        {!icon && t('spells.title')}
      </button>
      {open &&
        // out of the panel it stands in, whose rise animation would hold a fixed box inside it
        createPortal(
          <Modal title={label} kicker={t('campaign.party')} wide onClose={() => setOpen(false)}>
            <p className="mb-4 text-[0.95rem] leading-snug text-[#e3d3b4]">{t('spells.intro', { n: SPELLS_CARRIED })} {t('mana.how', { n: MANA.perRound })}</p>
            <div className="flex flex-col gap-3">
              {campaign.party.flatMap((h) => h.schools.map((sc) => <SchoolChoice key={`${h.cls}.${sc}`} campaign={campaign} who={h.cls} school={sc} onChange={onChange} />))}
            </div>
          </Modal>,
          document.body,
        )}
    </>
  );
}
