import type { LearnerProgress, LearningContent, Question, QuestionPack } from "../domain/types";
import { computeNextQuestionId } from "../domain/progress";

/** Play every pack in order, one after another. */
export const ALL_PACKS = "all";
const STORAGE_KEY = "2jolab-run.pack";

/** Packs in the content. Older manifests count as one pack. */
export function listPacks(content: LearningContent): QuestionPack[] {
  if (content.packs && content.packs.length > 0) return content.packs;
  return [{ id: "default", title: content.title }];
}

function itemPackId(content: LearningContent, item: Question): string {
  return item.packId ?? listPacks(content)[0]!.id;
}

export function isKnownPack(content: LearningContent, packId: string): boolean {
  return packId === ALL_PACKS || listPacks(content).some((pack) => pack.id === packId);
}

/** The playlist for one pack, or all items when the pack is "all" or unknown. */
export function selectPack(content: LearningContent, packId: string): LearningContent {
  if (!isKnownPack(content, packId) || packId === ALL_PACKS) return content;
  const items = content.items.filter((item) => itemPackId(content, item) === packId);
  return items.length === 0 ? content : { ...content, items };
}

export function packLabel(content: LearningContent, packId: string): string {
  if (!isKnownPack(content, packId) || packId === ALL_PACKS) {
    return `すべてのパック（${content.items.length}問）`;
  }
  const pack = listPacks(content).find((entry) => entry.id === packId)!;
  return `${pack.title}（${selectPack(content, packId).items.length}問）`;
}

/**
 * Where to start in a playlist. Uses the saved next question when it is in the playlist,
 * otherwise the first question in the playlist not heard yet, otherwise the first one.
 */
export function resolvePlaylistStart(playlist: LearningContent, progress: LearnerProgress | null): string {
  const next = progress?.nextQuestionId;
  if (next && playlist.items.some((item) => item.id === next)) return next;
  const sorted = [...playlist.items].sort((a, b) => a.order - b.order);
  return computeNextQuestionId(sorted, progress?.completedQuestionIds ?? []) ?? sorted[0]!.id;
}

export function loadSelectedPack(storage: Storage | null): string {
  try {
    return storage?.getItem(STORAGE_KEY) || ALL_PACKS;
  } catch {
    return ALL_PACKS;
  }
}

export function saveSelectedPack(storage: Storage | null, packId: string): void {
  try {
    storage?.setItem(STORAGE_KEY, packId);
  } catch {
    // Private mode: the choice lasts until reload.
  }
}
