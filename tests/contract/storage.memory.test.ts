import { describe, expect, it } from "vitest";
import {
  createMemoryAnswerRepository,
  createMemoryProgressRepository,
  createMemorySessionRepository,
} from "../../src/storage/idb";
import { mergeHeardIntoProgress } from "../../src/domain/progress";
import type { LearningSession, Question } from "../../src/domain/types";

const questions: Question[] = [
  { id: "q01", order: 0, audioUrl: "/a/1.wav", transcript: "A", choices: { A: "one", B: "two", C: "three" }, correctChoice: "A" },
  { id: "q02", order: 1, audioUrl: "/a/2.wav", transcript: "B", choices: { A: "one", B: "two", C: "three" }, correctChoice: "A" },
  { id: "q03", order: 2, audioUrl: "/a/3.wav", transcript: "C", choices: { A: "one", B: "two", C: "three" }, correctChoice: "A" },
];

function session(partial: Partial<LearningSession> & Pick<LearningSession, "id">): LearningSession {
  return {
    contentId: "c1",
    startedAt: "2026-11-29T00:00:00.000Z",
    endedAt: null,
    status: "active",
    heardQuestionIds: [],
    listenedCount: 0,
    distanceMeters: null,
    distanceStatus: "unavailable",
    cursorQuestionId: "q01",
    ...partial,
  };
}

describe("storage contract (memory)", () => {
  it("enforces listenedCount === unique heardQuestionIds on save", async () => {
    const repo = createMemorySessionRepository();
    await expect(
      repo.save(
        session({
          id: "s1",
          heardQuestionIds: ["q01", "q01"],
          listenedCount: 2,
        }),
      ),
    ).rejects.toThrow(/listenedCount/);

    await repo.save(
      session({
        id: "s1",
        heardQuestionIds: ["q01", "q02"],
        listenedCount: 2,
      }),
    );
    const loaded = await repo.getById("s1");
    expect(loaded?.listenedCount).toBe(2);
  });

  it("merges completedQuestionIds without duplicates and sets nextQuestionId", async () => {
    const progressRepo = createMemoryProgressRepository();
    await progressRepo.save({
      contentId: "c1",
      nextQuestionId: "q02",
      completedQuestionIds: ["q01"],
      updatedAt: "2026-11-29T00:00:00.000Z",
    });

    const existing = await progressRepo.get("c1");
    const updated = mergeHeardIntoProgress(
      existing,
      "c1",
      ["q01", "q02"],
      questions,
      "2026-11-29T02:00:00.000Z",
    );
    await progressRepo.save(updated);

    const saved = await progressRepo.get("c1");
    expect(saved?.completedQuestionIds).toEqual(["q01", "q02"]);
    expect(saved?.nextQuestionId).toBe("q03");
  });

  it("getActive returns the latest active session", async () => {
    const repo = createMemorySessionRepository([
      session({
        id: "old",
        startedAt: "2026-11-29T00:00:00.000Z",
        status: "active",
        heardQuestionIds: ["q01"],
        listenedCount: 1,
      }),
      session({
        id: "new",
        startedAt: "2026-11-29T03:00:00.000Z",
        status: "active",
        heardQuestionIds: [],
        listenedCount: 0,
      }),
    ]);
    const active = await repo.getActive();
    expect(active?.id).toBe("new");
  });

  it("stores answers with choice, input method, and timestamp", async () => {
    const repo = createMemoryAnswerRepository();
    await repo.save({
      id: "a2",
      sessionId: "s1",
      questionId: "q02",
      choice: "C",
      inputMethod: "button",
      answeredAt: "2026-11-29T00:02:00.000Z",
    });
    await repo.save({
      id: "a1",
      sessionId: "s1",
      questionId: "q01",
      choice: "A",
      inputMethod: "voice",
      answeredAt: "2026-11-29T00:01:00.000Z",
    });
    await repo.save({
      id: "other",
      sessionId: "s2",
      questionId: "q01",
      choice: "B",
      inputMethod: "voice",
      answeredAt: "2026-11-29T00:03:00.000Z",
    });

    const saved = await repo.listBySession("s1");
    expect(saved.map((answer) => answer.questionId)).toEqual(["q01", "q02"]);
    expect(saved[0]).toMatchObject({
      choice: "A",
      inputMethod: "voice",
      answeredAt: "2026-11-29T00:01:00.000Z",
    });
    expect(saved[1]?.inputMethod).toBe("button");
  });

  it("rejects an answer outside A/B/C or without an input method", async () => {
    const repo = createMemoryAnswerRepository();
    await expect(
      repo.save({
        id: "bad",
        sessionId: "s1",
        questionId: "q01",
        choice: "D" as "A",
        inputMethod: "voice",
        answeredAt: "2026-11-29T00:01:00.000Z",
      }),
    ).rejects.toThrow(/choice/);
    await expect(
      repo.save({
        id: "bad",
        sessionId: "s1",
        questionId: "q01",
        choice: "A",
        inputMethod: "keyboard" as "button",
        answeredAt: "2026-11-29T00:01:00.000Z",
      }),
    ).rejects.toThrow(/inputMethod/);
  });
});
