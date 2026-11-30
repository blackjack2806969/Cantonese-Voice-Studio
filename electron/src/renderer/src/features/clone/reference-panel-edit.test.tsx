import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cloneSettingsStore, patchCloneSettings } from '@/lib/store/clone-settings';

import { clearReference, setReferenceFile } from '@/lib/store/reference';

vi.mock('@/lib/audio/probe', () => ({ probeAudioDuration: async () => 4 }));
vi.mock('@/hooks/use-engines', () => ({ useEngines: () => ({ activeTts: null }) }));

const players = vi.hoisted(() => [] as Array<{ src: string }>);
const setWorkspace = vi.hoisted(() => vi.fn());
vi.mock('@/lib/store/workspace', () => ({ setWorkspace }));
vi.mock('@/hooks/use-profiles', () => ({
  useCreateCloneProfile: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useProfiles: () => ({
    data: [
      {
        id: 'v1',
        name: 'Scarlet',
        kind: 'clone',
        ref_audio_path: 'v1-abc.wav',
        audio_url: '/profiles/v1/audio?v=7',
      },
    ],
  }),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: ReactNode }) => <a href="#models">{children}</a>,
}));
vi.mock('./portrait-search', () => ({ PortraitSearch: () => null }));
vi.mock('./profile-image-editor', () => ({ ProfileImageEditor: () => null }));
vi.mock('@/components/waveform-player', () => ({
  WaveformPlayer: (props: { src: string }) => {
    players.push(props);
    return null;
  },
}));
import { ReferencePanel } from './reference-panel';

afterEach(() => {
  cleanup();
  clearReference();
  patchCloneSettings({ selectedProfileId: null });
  setWorkspace.mockClear();
});

it('opens the selected saved voice for editing without changing the selection', () => {
  patchCloneSettings({ selectedProfileId: 'v1' });
  render(<ReferencePanel />);

  expect(players.at(-1)?.src).toBe('/api/profiles/v1/audio?v=7');
  fireEvent.click(screen.getByRole('button', { name: /clone.edit_voice/ }));

  expect(setWorkspace).toHaveBeenCalledWith({ editingProfileId: 'v1', panel: null });
});

it('removes the source controls after loading and clears only the reference identity', async () => {
  patchCloneSettings({ text: 'Keep this script', speed: 1.25, language: 'Cantonese' });
  render(<ReferencePanel compact />);
  expect(screen.getByText('clone.drop_audio')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'clone.record' })).toBeInTheDocument();

  await act(() => setReferenceFile(new File(['sample'], 'reference.wav')));
  expect(screen.queryByText('clone.drop_audio')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'clone.record' })).not.toBeInTheDocument();
  expect(screen.getByText('reference.wav')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'clone.save_as_profile' })).toBeInTheDocument();
  act(() => patchCloneSettings({ refText: 'Previous reference', instruct: 'whisper' }));

  fireEvent.click(screen.getByRole('button', { name: 'clone.clear' }));
  expect(screen.getByText('clone.drop_audio')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'clone.record' })).toBeInTheDocument();
  expect(screen.queryByText('reference.wav')).not.toBeInTheDocument();
  expect(cloneSettingsStore.state).toMatchObject({
    refText: '', text: 'Keep this script', speed: 1.25, language: 'Cantonese', instruct: 'whisper',
  });
});
