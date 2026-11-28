const BASE = 'https://api.dicebear.com/11.x/sprouts/svg?backgroundColor=ff9db4,ffd5a8&backgroundColorFill=linear&backgroundColorAngle=45';

/** FNV-1a: the same name always gives the same seed, and DiceBear never receives the name itself. */
const seedFor = (name: string): string => {
  let hash = 0x811c9dc5;
  for (const char of name.trim().toLowerCase()) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
};

export const avatarUrl = (name: string): string => `${BASE}&seed=${seedFor(name)}`;
