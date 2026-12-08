/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { CHAT_MODELS, DEFAULT_CHAT_MODEL, buildsFor, fitsDevice, getChatModel } from './modelRegistry';

describe('model registry', () => {
  test('every entry is pinned, unique and has a build', () => {
    const keys = new Set<string>();
    for (const m of CHAT_MODELS) {
      expect(m.revision).toMatch(/^[0-9a-f]{40}$/);
      expect(keys.has(m.key)).toBe(false);
      keys.add(m.key);
      expect(m.builds.length).toBeGreaterThan(0);
    }
    expect(getChatModel(DEFAULT_CHAT_MODEL).status).toBe('available');
  });

  test('unknown keys fall back to the default model', () => {
    expect(getChatModel('nope').key).toBe(DEFAULT_CHAT_MODEL);
    expect(getChatModel(null).key).toBe(DEFAULT_CHAT_MODEL);
  });

  test('builds follow the device: best first, CPU only without WebGPU', () => {
    const gemma = getChatModel('gemma3-1b');
    expect(buildsFor(gemma, { webgpu: true, shaderF16: true }).map((b) => b.dtype)).toEqual(['q4f16', 'q4', 'int8']);
    expect(buildsFor(gemma, { webgpu: true, shaderF16: false }).map((b) => b.dtype)).toEqual(['q4', 'int8']);
    expect(buildsFor(gemma, { webgpu: false, shaderF16: false }).map((b) => b.dtype)).toEqual(['int8']);
  });

  test('GPU-only models are not offered without WebGPU fp16', () => {
    const e2b = getChatModel('gemma4-e2b');
    expect(fitsDevice(e2b, { webgpu: false, shaderF16: false, memoryGb: 8 })).toBe(false);
    expect(fitsDevice(e2b, { webgpu: true, shaderF16: false, memoryGb: 8 })).toBe(false);
    expect(fitsDevice(e2b, { webgpu: true, shaderF16: true, memoryGb: 8 })).toBe(true);
    expect(fitsDevice(getChatModel('gemma3-1b'), { webgpu: false, shaderF16: false, memoryGb: 2 })).toBe(false);
  });
});
