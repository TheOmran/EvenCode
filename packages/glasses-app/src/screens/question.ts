import type { Renderer } from "../display/renderer.js";
import { questionRebuild } from "../display/layouts.js";

export async function showQuestionScreen(
  renderer: Renderer,
  prompt: string,
  options: string[]
): Promise<void> {
  await renderer.rebuild(questionRebuild(prompt, options));
}
