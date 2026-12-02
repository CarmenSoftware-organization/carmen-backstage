import type { Report, ReviewNote, ReviewNotesSource } from "../types";
import { convertFrxCore, notesFromIssues } from "../convert/frx";
import { reviewNoteKey } from "./reviewNotes";

/**
 * Re-run the converter over the FRX source and turn its warnings into review notes for `report`.
 * Targets stay exactly as the converter made them: the Check panel decides live whether a target is
 * gone (element missing or renamed, band not on any page). Notes already ticked as reviewed
 * (`report.reviewNotesSource.reviewed`) are left out. A converter failure (FrxConvertError) is thrown.
 */
export function attachReviewNotes(
  report: Report,
  frx: { name: string; content: string; dialog?: string },
  nowIso: string,
): { notes: ReviewNote[]; source: ReviewNotesSource } {
  const core = convertFrxCore(frx.content, { name: frx.name, dialogXml: frx.dialog });
  const all = notesFromIssues(core.issues);
  const reviewed = report.reviewNotesSource && report.reviewNotesSource.reviewed ? report.reviewNotesSource.reviewed : [];
  const notes: ReviewNote[] = [];
  for (let i = 0; i < all.length; i++) {
    if (reviewed.indexOf(reviewNoteKey(all[i])) >= 0) continue;
    notes.push(all[i]);
  }
  const source: ReviewNotesSource = { templateName: frx.name, attachedAt: nowIso };
  if (reviewed.length > 0) source.reviewed = reviewed.slice();
  return { notes, source };
}
