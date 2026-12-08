import { buildsFor, type ChatModelSpec } from './modelRegistry';

/**
 * The on-device search model, and download sizes. Chat models: see modelRegistry.ts.
 * Sizes are the ONNX weight files on the Hugging Face Hub; they drive the
 * download progress bar before every file has reported its own size.
 */

export const EMBEDDING_MODEL = {
  id: 'onnx-community/embeddinggemma-300m-ONNX',
  label: 'EmbeddingGemma 300M',
  revision: '5090578d9565bb06545b4552f76e6bc2c93e4a66',
  // Activations don't support fp16, so the embedder stays on WASM at q8
  dtype: 'q8' as const,
  bytes: 309_000_000,
  // Matryoshka truncation of the 768-d output
  dimension: 256,
  maxTokens: 512,
  queryPrefix: 'task: search result | query: ',
  documentPrefix: (title?: string) => `title: ${title?.trim() || 'none'} | text: `
};

/** One-time download for a chat model on this device (its best runnable build + the search model) */
export function downloadBytesFor(spec: ChatModelSpec, webgpu: boolean, shaderF16: boolean): number {
  const build = buildsFor(spec, { webgpu, shaderF16 })[0] ?? spec.builds[spec.builds.length - 1];
  return build.bytes + EMBEDDING_MODEL.bytes;
}

export const formatGb = (bytes: number) => `${(bytes / 1e9).toFixed(1)} GB`;
