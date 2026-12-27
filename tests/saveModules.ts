// Everything the game keeps in storage, as one set for the save suites (src/game: storage, tabs, saves, transfer).
export async function saveModules() {
  return {
    ...(await import('../src/game/storage')),
    ...(await import('../src/game/tabs')),
    ...(await import('../src/game/saves')),
    ...(await import('../src/game/transfer')),
  };
}
export type SaveModules = Awaited<ReturnType<typeof saveModules>>;
