import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { toast } from 'sonner';
import { describeError } from '@/lib/api/client';
import {
  clearHistory,
  deleteHistoryItem,
  listHistory,
  setHistoryStarred,
  type ClearHistoryResult,
  type StarredResponse,
} from '@/lib/api/history';
import type { HistoryItem } from '@/lib/api/types';
import { tr } from '@/lib/i18n-text';
import { queryKeys } from '@/lib/query';
import { useBackendStatus } from './use-backend-status';
import { isBackendReachable } from '@shared/utils/backendStage';
import { activePlaybackSource, stopActivePlayback } from '@/lib/audio/playback';
import { closeDock, isClipPlaying, nowPlayingStore } from '@/lib/store/now-playing';
import { clearLatestOutput, outputStore } from '@/lib/store/output';
import { openTake, useSelectedTake } from '@/lib/store/takes';

const HISTORY_STALE_MS = 10_000;

export function useHistory(): UseQueryResult<HistoryItem[]> {
  const status = useBackendStatus();
  return useQuery({
    queryKey: queryKeys.history,
    queryFn: listHistory,
    staleTime: HISTORY_STALE_MS,
    enabled: isBackendReachable(status.stage),
  });
}

export function useDeleteHistoryItem(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteHistoryItem,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.history }),
    onError: (err) => {
      toast.error(tr('clone.history_delete_failed', { message: describeError(err) }));
    },
  });
}

export const clearHistoryMutationKey = ['clear-generation-history'] as const;

export function useClearHistory(): UseMutationResult<ClearHistoryResult, Error, boolean> {
  const queryClient = useQueryClient();
  const selectedTake = useSelectedTake();
  return useMutation({
    mutationKey: clearHistoryMutationKey,
    mutationFn: clearHistory,
    onSuccess: async ({ deleted_ids }) => {
      const deleted = new Set(deleted_ids);
      const outputId = outputStore.state.result?.id;
      if (outputId && deleted.has(outputId)) {
        if (activePlaybackSource() === 'output') stopActivePlayback();
        clearLatestOutput();
      }
      const dock = nowPlayingStore.state;
      if (dock?.source.startsWith('take-') && deleted.has(dock.source.slice('take-'.length))) {
        if (isClipPlaying(activePlaybackSource(), dock.source)) stopActivePlayback();
        closeDock();
      }
      if (selectedTake && deleted.has(selectedTake.id)) openTake(null);
      await queryClient.cancelQueries({ queryKey: queryKeys.history });
      queryClient.setQueryData<HistoryItem[]>(queryKeys.history, (takes) =>
        takes?.filter((take) => !deleted.has(take.id)),
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.history });
    },
    onError: (err) => {
      toast.error(tr('clone.history_clear_failed', { message: describeError(err) }));
    },
  });
}

export interface ToggleStarredInput {
  id: string;
  starred: boolean;
}

export function useToggleStarred(): UseMutationResult<StarredResponse, Error, ToggleStarredInput> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, starred }: ToggleStarredInput) => setHistoryStarred(id, starred),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: queryKeys.history }),
    onError: (err) => {
      toast.error(tr('clone.history_star_failed', { message: describeError(err) }));
    },
  });
}
