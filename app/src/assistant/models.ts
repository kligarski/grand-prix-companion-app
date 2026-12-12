// The model the assistant runs, and its files on the phone. It comes from the
// react-native-executorch registry; `DEFAULT` picks the export this device runs best: MLX on an
// iPhone, XNNPACK on the iOS simulator and on Android. Qwen 3 4B because the smaller models tried
// (Qwen 3 1.7B, LFM) skipped the tools and made answers up; on an iPhone 15 Pro it answers in a
// few seconds.

import RNBlobUtil from "react-native-blob-util";
import { getResourceCachePath, models, setTelemetryEnabled, type LLMModel } from "react-native-executorch";

// The library reports each model download unless told not to. Set before anything downloads.
setTelemetryEnabled(false);

export type AssistantModel = {
  label: string;
  model: LLMModel;
  /** Measured download size of the model files in GB, by backend. */
  sizeGb: { mlx: number; xnnpack: number };
};

export const ASSISTANT_MODEL: AssistantModel = {
  label: "Qwen 3 4B",
  model: models.llm.QWEN3_4B.DEFAULT,
  sizeGb: { mlx: 2.9, xnnpack: 2.7 },
};

/** The model file's backend decides the size: the iOS simulator gets the XNNPACK file, like Android. */
function sizeGb({ model, sizeGb }: AssistantModel): number {
  const path = typeof model.modelPath === "string" ? model.modelPath : "";
  return path.includes("/mlx/") ? sizeGb.mlx : sizeGb.xnnpack;
}

/** "about 0.9 GB" */
export function downloadSize(model: AssistantModel): string {
  return `about ${sizeGb(model).toFixed(1)} GB`;
}

/** Where the library keeps a model's files once downloaded. */
function cachePaths(model: LLMModel): string[] {
  const { modelPath, tokenizerPath, tokenizerConfigPath } = model;
  const sources = [tokenizerPath, tokenizerConfigPath];
  if (typeof modelPath === "string") sources.push(modelPath);
  else if ("programPath" in modelPath) sources.push(modelPath.programPath, ...[modelPath.dataMapPath].flat());
  return sources.map(getResourceCachePath);
}

/**
 * `downloaded` when every file of the model is on the phone, so loading it downloads nothing.
 * `partial` when a download stopped halfway: the library keeps the bytes in a `.partial` file
 * next to the file and carries on from there.
 */
export async function downloadState(model: AssistantModel): Promise<"downloaded" | "partial" | "none"> {
  const paths = cachePaths(model.model);
  const exists = (path: string) => RNBlobUtil.fs.exists(path);
  if ((await Promise.all(paths.map(exists))).every(Boolean)) return "downloaded";
  const partial = await Promise.all(paths.map((path) => exists(`${path}.partial`)));
  return partial.some(Boolean) ? "partial" : "none";
}

// Every file the library downloads goes into one folder. The app uses the library only for the
// assistant, so the whole folder is the assistant's: finished files, unfinished parts, and files
// a later library version no longer asks for.
const CACHE_DIRECTORY = getResourceCachePath(ASSISTANT_MODEL.model.tokenizerPath).replace(
  /\/[^/]*$/,
  "",
);

async function directorySize(path: string): Promise<number> {
  const entries = await RNBlobUtil.fs.ls(path, { stats: true });
  const sizes = await Promise.all(
    entries.map((entry) => (entry.type === "directory" ? directorySize(entry.path) : Number(entry.size) || 0)),
  );
  return sizes.reduce((total, size) => total + size, 0);
}

/**
 * Deletes everything the assistant downloaded. Returns how many bytes that freed, 0 when there was
 * nothing. Rejects when the files couldn't be deleted.
 */
export async function deleteDownloadedModel(): Promise<number> {
  if (!(await RNBlobUtil.fs.exists(CACHE_DIRECTORY))) return 0;
  const size = await directorySize(CACHE_DIRECTORY);
  await RNBlobUtil.fs.unlink(CACHE_DIRECTORY);
  return size;
}
