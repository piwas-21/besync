/** A translated value: plain text, or a {one, other} pair picked by count (EN and NL share the rule: one when count is 1). */
export type PluralEntry = { readonly one: string; readonly other: string };
export type Entry = string | PluralEntry;

/** The NL file of a namespace must have exactly the keys of its EN file, with the same entry shape. */
export type Translations<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : PluralEntry;
};
