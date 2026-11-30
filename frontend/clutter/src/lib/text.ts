// Small wording helpers B's screens share. Files that Vitest runs import this
// by relative path: Vitest has no "@/" alias.

// plural counts a noun: "1 block", "3 blocks".
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const join = (names: string[], word: string) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} ${word} ${names[names.length - 1]}`;

// joinAnd lists names in a sentence: "a", "a and b", "a, b and c".
export const joinAnd = (names: string[]) => join(names, "and");

// joinOr lists choices in a sentence: "a", "a or b", "a, b or c".
export const joinOr = (names: string[]) => join(names, "or");
