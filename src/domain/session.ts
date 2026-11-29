import type { LearningSession } from "./types";

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

export function createReadySession(
  id: string,
  contentId: string,
  startedAt: string,
  cursorQuestionId: string | null,
): LearningSession {
  return {
    id,
    contentId,
    startedAt,
    endedAt: null,
    status: "ready",
    heardQuestionIds: [],
    listenedCount: 0,
    distanceMeters: null,
    distanceStatus: "unavailable",
    cursorQuestionId,
  };
}

export function activateSession(session: LearningSession): LearningSession {
  if (session.status !== "ready") {
    throw new Error(`Cannot activate session in status "${session.status}"`);
  }
  return {
    ...session,
    status: "active",
  };
}

export function recordHeardQuestion(
  session: LearningSession,
  questionId: string,
  nextCursorQuestionId: string | null,
): LearningSession {
  if (session.status !== "active") {
    throw new Error(`Cannot record heard question in status "${session.status}"`);
  }
  const heardQuestionIds = session.heardQuestionIds.includes(questionId)
    ? session.heardQuestionIds
    : [...session.heardQuestionIds, questionId];
  return {
    ...session,
    heardQuestionIds,
    listenedCount: uniqueIds(heardQuestionIds).length,
    cursorQuestionId: nextCursorQuestionId,
  };
}

export function endSession(
  session: LearningSession,
  endedAt: string,
): LearningSession {
  if (session.status === "ended") {
    throw new Error("Session already ended");
  }
  return {
    ...session,
    status: "ended",
    endedAt,
    listenedCount: uniqueIds(session.heardQuestionIds).length,
  };
}
