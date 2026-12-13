import { describe, expect, it } from "vitest";
import type { LearningContent } from "../../src/domain/types";
import { renderHome } from "../../src/app/views/home";
import { renderProgress } from "../../src/app/views/progress";
import { summarizeProgress } from "../../src/domain/progress";

function mount(): HTMLElement {
  return {
    innerHTML: "",
    querySelector: () => null,
  } as unknown as HTMLElement;
}

const content: LearningContent = {
  id: "c1",
  title: `Part <script>alert("x")</script>`,
  part: "part2",
  items: [
    {
      id: "q<1>",
      order: 0,
      audioUrl: "audio/q.wav",
      transcript: "Where is the station?",
      choices: { A: "one", B: "two", C: "three" },
      correctChoice: "A",
    },
  ],
};

describe("home and progress text", () => {
  it("escapes content, status, and errors before inserting them", () => {
    const el = mount();
    renderHome(
      el,
      {
        content,
        progress: null,
        cacheReady: false,
        cacheProgress: { ready: 0, total: 1 },
        cacheMessage: "ready <b>now</b>",
        preparing: false,
        error: `failed & "quoted"`,
      },
      { onPrepareAudio() {}, onStart() {}, onOpenProgress() {} },
    );

    expect(el.innerHTML).toContain(
      "Part &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
    );
    expect(el.innerHTML).toContain("q&lt;1&gt;");
    expect(el.innerHTML).toContain("ready &lt;b&gt;now&lt;/b&gt;");
    expect(el.innerHTML).toContain("failed &amp; &quot;quoted&quot;");
    expect(el.innerHTML).not.toContain("<script>");
    expect(el.innerHTML).not.toContain("<b>");
  });

  it("links the English credit to the repository", () => {
    const el = mount();
    renderHome(
      el,
      {
        content: null,
        progress: null,
        cacheReady: false,
        cacheProgress: { ready: 0, total: 0 },
        cacheMessage: "",
        preparing: false,
        error: null,
      },
      { onPrepareAudio() {}, onStart() {}, onOpenProgress() {} },
    );

    expect(el.innerHTML).toContain("走りながらリスニング");
    expect(el.innerHTML).toContain(
      'href="https://github.com/my9edn1213/2jolab-run#built-with-grok"',
    );
    expect(el.innerHTML).toContain("About / Built with Grok Bot + Grok Build");
  });

  it("escapes a progress error before inserting it", () => {
    const el = mount();
    renderProgress(
      el,
      {
        summary: summarizeProgress([], null, content),
        error: `next <story>`,
      },
      { onHome() {} },
    );
    expect(el.innerHTML).toContain("next &lt;story&gt;");
    expect(el.innerHTML).not.toContain("<story>");
  });
});

describe("home pack selector", () => {
  it("shows the pack choices and marks the chosen one", () => {
    const el = mount();
    renderHome(
      el,
      {
        content,
        progress: null,
        cacheReady: true,
        cacheProgress: { ready: 1, total: 1 },
        cacheMessage: "",
        preparing: false,
        error: null,
        packs: {
          selected: "office",
          options: [
            { id: "all", label: "すべてのパック（25問）" },
            { id: "office", label: "Office <10>" },
          ],
        },
      },
      { onPrepareAudio() {}, onStart() {}, onOpenProgress() {} },
    );
    expect(el.innerHTML).toContain("問題パック");
    expect(el.innerHTML).toContain('<option value="office" selected>Office &lt;10&gt;</option>');
    expect(el.innerHTML).toContain("すべてのパック（25問）");
  });

  it("counts only the playlist's questions in the home progress line", () => {
    const el = mount();
    renderHome(
      el,
      {
        content,
        progress: { contentId: "c1", completedQuestionIds: ["q<1>", "other"], nextQuestionId: null, updatedAt: "" },
        cacheReady: true,
        cacheProgress: { ready: 1, total: 1 },
        cacheMessage: "",
        preparing: false,
        error: null,
      },
      { onPrepareAudio() {}, onStart() {}, onOpenProgress() {} },
    );
    expect(el.innerHTML).toContain("進捗 1/1");
  });
});
