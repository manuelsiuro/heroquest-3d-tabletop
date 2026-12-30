// The number a player comes back with from another device: taken, changed or given up while they sit.
import { useState } from 'react';
import { audio } from '../../game/audio';
import { t } from '../../i18n';
import { Modal } from '../components/Modal';
import { Field, INPUT } from './parts';

export function NumberModal({ has, onPin, onClose }: { /** They have one already. */ has: boolean; onPin(pin: string): void; onClose(): void }) {
  const [pin, setPin] = useState('');
  const take = (to: string) => {
    audio.play('select');
    onPin(to);
    onClose();
  };
  return (
    <Modal
      title={t('lan.pin.title')}
      onClose={onClose}
      footer={
        <>
          {has && (
            <button className="f-btn" onClick={() => take('')}>
              {t('lan.pin.none')}
            </button>
          )}
          <button className="f-btn f-btn-ember" form="lan-own" disabled={!pin}>
            {t('lan.pin.keep')}
          </button>
        </>
      }
    >
      <form
        id="lan-own"
        onSubmit={(e) => {
          e.preventDefault();
          if (pin) take(pin);
        }}
      >
        <Field label={t(has ? 'lan.pin.other' : 'lan.pin.yours')} note={t('lan.join.pinWhy')} id="lan-own-pin">
          <input id="lan-own-pin" data-autofocus className={INPUT} inputMode="numeric" autoComplete="off" maxLength={8} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
        </Field>
      </form>
    </Modal>
  );
}
