import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRef } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { RecentTakes } from './voices-sidebar';
import { queryKeys } from '@/lib/query';

const mocks = vi.hoisted(() => ({ generating: false, list: vi.fn(), clear: vi.fn() }));
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  useNavigate: () => vi.fn(),
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
vi.mock('@/hooks/use-backend-status', () => ({
  useBackendStatus: () => ({ stage: 'ready' }),
}));
vi.mock('@/hooks/use-generate', () => ({
  useGenerateClone: () => ({ isGenerating: mocks.generating, clearFinished: () => {} }),
}));
vi.mock('@/lib/api/history', async (original) => ({
  ...(await original<object>()),
  listHistory: mocks.list,
  clearHistory: mocks.clear,
}));

afterEach(() => {
  cleanup();
  mocks.generating = false;
  mocks.list.mockReset();
  mocks.clear.mockReset();
});

it('shares the clear action, default retention and refreshed cache across both History views', async () => {
  const takes = [
    { id: 'star', text: 'Starred audio', starred: true, created_at: 1 },
    { id: 'plain', text: 'Other audio', starred: false, created_at: 2 },
  ];
  let saved = takes;
  let finish: () => void = () => {};
  mocks.list.mockImplementation(async () => saved);
  mocks.clear.mockImplementation(async (keepStarred: boolean) => {
    if (keepStarred) await new Promise<void>((resolve) => { finish = resolve; });
    const removed = saved.filter((take) => !keepStarred || !take.starred);
    saved = saved.filter((take) => !removed.includes(take));
    return { cleared: true, deleted_ids: removed.map((take) => take.id) };
  });
  const client = new QueryClient();
  client.setQueryData(queryKeys.history, takes);
  const cloneRef = createRef<HTMLDivElement>();
  const historyRef = createRef<HTMLDivElement>();
  const views = () => (
    <QueryClientProvider client={client}>
      <div ref={cloneRef} data-testid="clone"><RecentTakes scrollRef={cloneRef} workspace /></div>
      <div ref={historyRef} data-testid="history"><RecentTakes scrollRef={historyRef} onOpen={() => {}} /></div>
    </QueryClientProvider>
  );
  const { rerender } = render(views());
  const clone = within(screen.getByTestId('clone'));
  const history = within(screen.getByTestId('history'));
  const clear = (view: typeof clone) => view.getByRole('button', { name: 'clone.history_clear' });
  const confirm = () => within(screen.getByRole('dialog'));

  mocks.generating = true;
  rerender(views());
  expect(clear(clone)).toBeDisabled();
  expect(clear(history)).toBeDisabled();
  mocks.generating = false;
  rerender(views());
  fireEvent.click(clone.getByRole('button', { name: 'clone.history_starred' }));
  expect(clone.queryByText('Other audio')).toBeNull();
  fireEvent.click(clear(clone));
  await screen.findByRole('dialog');
  expect(confirm().getByRole('checkbox', { name: 'clone.history_keep_starred' })).toBeChecked();
  fireEvent.click(confirm().getByRole('button', { name: 'common.cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(mocks.clear).not.toHaveBeenCalled();

  fireEvent.click(clear(clone));
  await screen.findByRole('dialog');
  fireEvent.click(confirm().getByRole('button', { name: 'common.delete' }));
  await waitFor(() => expect(mocks.clear.mock.lastCall?.[0]).toBe(true));
  await waitFor(() => expect(confirm().getByRole('button', { name: 'common.delete' })).toBeDisabled());
  finish();
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(history.queryByText('Other audio')).toBeNull();
  expect(history.getByText('Starred audio')).toBeInTheDocument();
  expect(clone.getByText('Starred audio')).toBeInTheDocument();

  fireEvent.click(clear(history));
  await screen.findByRole('dialog');
  fireEvent.click(confirm().getByRole('checkbox'));
  fireEvent.click(confirm().getByRole('button', { name: 'common.delete' }));
  await waitFor(() => expect(client.getQueryData(queryKeys.history)).toEqual([]));
  expect(mocks.clear.mock.lastCall?.[0]).toBe(false);
  expect(clone.queryByRole('button', { name: 'clone.history_clear' })).toBeNull();
  expect(history.queryByRole('button', { name: 'clone.history_clear' })).toBeNull();
});
