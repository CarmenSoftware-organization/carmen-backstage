import type { ReviewNoteTarget } from "../types";

/** Identity of a note across re-attaches: `kind:id|message` (`|message` alone when it has no target). */
export function reviewNoteKey(n: { target?: ReviewNoteTarget; message: string }): string {
  return (n.target ? n.target.kind + ":" + n.target.id : "") + "|" + n.message;
}
