// RC-53, RC-55: what `nodex.vigencia_of` answers, and how Claude is shown it. Free of the session so a test reads it.

export type Ref = { id: string; title: string };
export type Vigencia = { replaces?: Ref[]; replacedBy?: Ref[]; current?: Ref[]; chain?: Ref[] };

const titles = (refs: Ref[] | undefined) => refs?.map((ref) => ref.title);

/** What a hit in a list says of its place: only a note that was replaced carries anything. */
export function replacedBrief(vigencia: Vigencia | null | undefined) {
  return vigencia?.replacedBy ? { replacedBy: titles(vigencia.replacedBy), current: titles(vigencia.current) } : {};
}

/** What `read_note` adds to its answer: the replacement, the heads, the chain A→B→C, and what this note replaces. */
export function vigenciaBrief(vigencia: Vigencia) {
  return {
    ...replacedBrief(vigencia),
    ...(vigencia.chain ? { chain: titles(vigencia.chain) } : {}),
    ...(vigencia.replaces ? { replaces: titles(vigencia.replaces) } : {}),
  };
}
