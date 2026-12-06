import { GOOD_SCORE } from "./score";

/**
 * Spoken between questions. A good score names the number. A low score
 * tells the runner which way to move their pace, without a long sentence.
 */
export function fitCuePhrase(score: number, bpm: number, targetBpm: number): string {
  const rounded = Math.round(score);
  if (score >= GOOD_SCORE) return `スコア${rounded}、いいペースです`;
  if (bpm > targetBpm) return "少しペースを落とすと覚えやすくなります";
  return "もう少しペースを上げてもOKです";
}

export function speakJapanese(text: string): Promise<void> {
  if (typeof window === "undefined" || !window.speechSynthesis) return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "ja-JP";
    utterance.rate = 1.05;
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    window.setTimeout(finish, 4000);
  });
}
