import type { AnswerInputMethod } from "../domain/types";

export type AdvanceTrigger = AnswerInputMethod | "skip";

/**
 * A tapped A/B/C answer records the choice and moves on, but must not start
 * audio. Voice answers and skip keep the run going without another tap.
 */
export function shouldAutoplayAfter(trigger: AdvanceTrigger): boolean {
  return trigger !== "button";
}
