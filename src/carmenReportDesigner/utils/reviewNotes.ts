import type { ReviewNoteTarget } from "../types";

/** Identity of a note across re-attaches: `kind:id|message`, or `report|message` when it has no target. */
export function reviewNoteKey(n: { target?: ReviewNoteTarget; message: string }): string {
  return (n.target ? n.target.kind + ":" + n.target.id : "report") + "|" + n.message;
}
