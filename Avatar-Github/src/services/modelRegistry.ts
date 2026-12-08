/**
 * Chat models Avatar Network can run. Adding a model = one entry here, then a run of the
 * notes-accuracy harness; it becomes 'available' only once it scores at least as well as the
 * default. Every entry is pinned to a Hub commit so upstream changes can't break the app.
 */

export type ModelDevice = 'webgpu' | 'wasm';

export interface ModelBuild {
  device: ModelDevice;
  dtype: string;
  // Total download for this build (weights + embeddings), from the repo's file list
  bytes: number;
  // WebGPU build that needs the adapter's shader-f16 feature
  needsF16?: boolean;
  // The repo config claims external weights but this build is one file (transformers.js hangs otherwise)
  singleFile?: boolean;
}

export interface ChatModelSpec {
  // Stable id stored in settings and on Avatars
  key: string;
  // Hugging Face repo
  id: string;
  // Pinned commit, never 'main'
  revision: string;
  label: string;
  tier: 'standard' | 'quality';
  contextWindow: number;
  // Below this (when the browser reports it) the model isn't offered
  minMemoryGb: number;
  // Best first: the worker tries each build this device can run, in order
  builds: ModelBuild[];
  status: 'available' | 'coming-soon';
  // One line for the Models card
  description: string;
  // Measured with the notes-accuracy harness, e.g. "21/22 facts from notes"
  accuracy?: string;
}

export const CHAT_MODELS: ChatModelSpec[] = [
  {
    key: 'gemma3-1b',
    id: 'onnx-community/gemma-3-1b-it-ONNX',
    revision: 'a58439f40017d3b99c7d378ff525e54e0ba08ebf',
    label: 'Gemma 3 1B',
    tier: 'standard',
    contextWindow: 32_768,
    minMemoryGb: 4,
    status: 'available',
    description: "Google's small chat model: fast, answers from your notes first.",
    accuracy: '21/22 facts from notes',
    // The 4-bit builds use a quantized embedding gather that ONNX Runtime's WASM backend can't run,
    // so the CPU path uses int8
    builds: [
      { device: 'webgpu', dtype: 'q4f16', bytes: 763_000_000, needsF16: true },
      { device: 'webgpu', dtype: 'q4', bytes: 859_000_000 },
      { device: 'wasm', dtype: 'int8', bytes: 1_002_000_000, singleFile: true }
    ]
  },
  {
    key: 'gemma4-e2b',
    id: 'onnx-community/gemma-4-E2B-it-ONNX',
    revision: '6f21c99d7e18237f8d2ce92aadfdbfeba877f63a',
    label: 'Gemma 4 E2B',
    tier: 'quality',
    contextWindow: 32_768,
    minMemoryGb: 16,
    // Not yet verified to load with AutoModelForCausalLM, nor measured: keep off until both are done
    status: 'coming-soon',
    description: 'Noticeably stronger reasoning for laptops with a capable graphics chip.',
    // Text-only: decoder_model_merged_q4f16 (1.52 GB) + embed_tokens_q4f16 (1.59 GB)
    builds: [{ device: 'webgpu', dtype: 'q4f16', bytes: 3_111_000_000, needsF16: true }]
  }
];

export const DEFAULT_CHAT_MODEL = 'gemma3-1b';

const SELECTED_KEY = 'avatar_chat_model_v1';
// Earlier versions kept one flag for the single chat model
const LEGACY_READY_FLAG = 'lumen_models_ready_v1';

export const getChatModel = (key?: string | null): ChatModelSpec =>
  CHAT_MODELS.find((m) => m.key === key) ?? CHAT_MODELS.find((m) => m.key === DEFAULT_CHAT_MODEL)!;

/** The model the user chose; an unknown or unavailable choice falls back to the default */
export function selectedChatModel(): ChatModelSpec {
  try {
    const spec = getChatModel(localStorage.getItem(SELECTED_KEY));
    return spec.status === 'available' ? spec : getChatModel(DEFAULT_CHAT_MODEL);
  } catch {
    return getChatModel(DEFAULT_CHAT_MODEL);
  }
}

export function saveSelectedChatModel(key: string) {
  try {
    localStorage.setItem(SELECTED_KEY, key);
  } catch {
    // Storage unavailable: the choice lasts for this visit
  }
}

/** localStorage flag set once this model has fully loaded; returning visitors then load it from cache */
export const readyFlagKey = (key: string) => `avatar_model_ready:${key}`;

export function isModelDownloaded(key: string): boolean {
  try {
    if (localStorage.getItem(readyFlagKey(key)) === 'true') return true;
    return key === DEFAULT_CHAT_MODEL && localStorage.getItem(LEGACY_READY_FLAG) === 'true';
  } catch {
    return false;
  }
}

export function setModelDownloaded(key: string, downloaded: boolean) {
  try {
    if (downloaded) localStorage.setItem(readyFlagKey(key), 'true');
    else {
      localStorage.removeItem(readyFlagKey(key));
      if (key === DEFAULT_CHAT_MODEL) localStorage.removeItem(LEGACY_READY_FLAG);
    }
  } catch {
    // Storage unavailable: the next visit shows the download button again
  }
}

/** Builds of this model the device can run, best first */
export function buildsFor(spec: ChatModelSpec, device: { webgpu: boolean; shaderF16: boolean }): ModelBuild[] {
  return spec.builds.filter((b) => (b.device === 'wasm' || device.webgpu) && (!b.needsF16 || device.shaderF16));
}

/** Whether the model is offered on this device: a build it can run and enough reported memory */
export function fitsDevice(spec: ChatModelSpec, device: { webgpu: boolean; shaderF16: boolean; memoryGb: number | null }): boolean {
  // deviceMemory is capped at 8 by browsers, so 8 means "8 or more"
  const enoughMemory = device.memoryGb === null || device.memoryGb >= Math.min(spec.minMemoryGb, 8);
  return enoughMemory && buildsFor(spec, device).length > 0;
}
