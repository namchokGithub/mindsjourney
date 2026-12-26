import { create } from 'zustand';

/** One choice out of `names` that survives a reload. The first name is the default. */
export function createSavedChoice<Name extends string>(key: string, names: readonly Name[]) {
  const saved = localStorage.getItem(key);
  const useChoice = create<{ name: Name }>(() => ({
    name: names.find((name) => name === saved) ?? names[0],
  }));
  const choose = (name: Name) => {
    localStorage.setItem(key, name);
    useChoice.setState({ name });
  };
  return { useChoice, choose };
}
