import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTtsReadiness, useTtsReadinessInfo } from './use-tts-readiness';

const state = vi.hoisted(() => ({
  backendStage: 'ready',
  cantonese: false,
  modelInstalled: undefined as boolean | undefined,
  localReady: false,
  supportsCloning: true,
  enginesError: null as DOMException | null,
  catalogueError: false,
  activeModel: 'k2-fsa/OmniVoice' as string | null,
}));
vi.mock('@/lib/cantonese-studio', () => ({ isCantoneseStudio: () => state.cantonese }));

vi.mock('./use-backend-status', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./use-backend-status')>();
  return { ...actual, useBackendStatus: () => ({ stage: state.backendStage }) };
});

vi.mock('./use-engines', () => ({
  engineFamilyState: (data: Record<string, unknown> | undefined, family: string) => data?.[family],
  useEngines: () => ({
    data: {
      tts: {
        active: 'omnivoice',
        active_model: state.activeModel,
        model_installed: state.modelInstalled,
        backends: [
          {
            id: 'omnivoice',
            available: state.localReady,
            supports_cloning: state.supportsCloning,
          },
        ],
      },
    },
    activeTts: { available: state.localReady },
    activeTtsReady: state.localReady,
    isLoading: false,
    isError: Boolean(state.enginesError),
    error: state.enginesError,
  }),
}));

vi.mock('@/features/settings/model-catalogue-query', () => ({
  useModelCatalogue: () => ({
    data: {
      models: [
        {
          repo_id: 'k2-fsa/OmniVoice',
          installed: state.localReady,
          incomplete: false,
        },
      ],
    },
    isLoading: false,
    isError: state.catalogueError,
  }),
}));

describe('local TTS readiness', () => {
  beforeEach(() => {
    Object.assign(state, {
      backendStage: 'ready',
      cantonese: false,
      modelInstalled: undefined,
      localReady: false,
      supportsCloning: true,
      enginesError: null,
      catalogueError: false,
      activeModel: 'k2-fsa/OmniVoice',
    });
  });

  it('blocks an unavailable local engine', () => {
    expect(renderHook(() => useTtsReadiness()).result.current).toBe('engine');
  });

  it('allows an installed local engine', () => {
    state.localReady = true;
    expect(renderHook(() => useTtsReadiness()).result.current).toBeNull();
  });

  it('uses the managed sidecar verdict without depending on the model catalogue', () => {
    state.activeModel = null;
    state.catalogueError = true;
    const readiness = renderHook(() => useTtsReadiness('clone'));
    expect(readiness.result.current).toBe('engine');
    state.localReady = true;
    readiness.rerender();
    expect(readiness.result.current).toBeNull();
  });

  it('blocks cloning with a model that would ignore the reference', () => {
    state.localReady = true;
    state.supportsCloning = false;
    expect(renderHook(() => useTtsReadiness('clone')).result.current).toBe('cloning');
  });

  it('keeps generation available while a live backend is only busy', () => {
    state.backendStage = 'unresponsive';
    state.localReady = true;
    expect(renderHook(() => useTtsReadiness()).result.current).toBeNull();
  });

  it('still blocks generation when the backend is terminally gone', () => {
    state.backendStage = 'crashed';
    state.localReady = true;
    expect(renderHook(() => useTtsReadiness()).result.current).toBe('loading');
  });

  it('recovers from a timed-out refresh without reporting missing runtime', () => {
    Object.assign(state, { cantonese: true, localReady: true, modelInstalled: true });
    const check = renderHook(() => useTtsReadinessInfo('clone'));
    state.enginesError = new DOMException('Timed out', 'TimeoutError');
    check.rerender();
    expect(check.result.current).toEqual({ blocker: 'loading', omniVoiceStatus: 'timeout' });
    state.backendStage = 'unresponsive';
    check.rerender();
    expect(check.result.current).toEqual({ blocker: 'loading', omniVoiceStatus: 'busy' });
    Object.assign(state, { backendStage: 'ready', enginesError: null });
    check.rerender();
    expect(check.result.current).toEqual({ blocker: null, omniVoiceStatus: 'ready' });
  });

  it.each([
    [false, true, 'runtime', 'engine'],
    [true, false, 'model', 'engine'],
    [true, undefined, 'checking', 'loading'],
    [true, true, 'ready', null],
  ] as const)('gates packaged synthesis with runtime %s and weights %s', (runtime, weights, status, blocker) => {
    Object.assign(state, { cantonese: true, localReady: runtime, modelInstalled: weights });
    expect(renderHook(() => useTtsReadinessInfo('clone')).result.current)
      .toEqual({ blocker, omniVoiceStatus: status });
  });
});
