// All of the player's progress, handed to the browser as a file to keep.
import { exportSaveData } from '../game/transfer';

export function downloadSave() {
  const url = URL.createObjectURL(new Blob([exportSaveData()], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `ashen-vaults-save-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  // (some browsers read the file only after the click)
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
