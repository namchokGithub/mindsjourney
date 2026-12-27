import { create } from 'zustand';

/** One choice out of `names` that survives a reload. The first name is the default. */
export function createSavedChoice<Name extends string>(key: string, names: readonly Name[]) {
  const saved = localStorage.getItem(key);
  const useChoice = create<{ name: Name }>(() => ({
    name: names.find((name) => name === saved) ?? names[0],
  }));
  const choose = (name: Name) => {
    localStorage.setItem(key, name);
    // Listeners start a fade, so tell them only about a real change.
    if (useChoice.getState().name !== name) useChoice.setState({ name });
  };
  const reset = () => choose(names[0]);
  const useIsDefault = () => useChoice((state) => state.name === names[0]);
  return { useChoice, choose, reset, useIsDefault };
}
