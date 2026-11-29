import { useQueryClient } from '@tanstack/react-query';
import { useStore } from '@tanstack/react-store';
import { Store } from '@tanstack/store';
import { DownloadIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useModelCatalogue } from '@/features/settings/model-catalogue-query';

const WHISPER_SMALL = 'alvanlii/whisper-small-cantonese';
const progress = new Store<number | null>(null);

export function CantoneseWhisperSetup({ onInstalled }: { onInstalled?: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const percent = useStore(progress);
  const catalogue = useModelCatalogue();
  const model = catalogue.data?.models.find((item) => item.repo_id === WHISPER_SMALL);
  const bridge = window.voicestudio?.backend;

  const install = async () => {
    if (!bridge?.installWhisperSmall || progress.state !== null) return;
    progress.setState(() => 0);
    const unsubscribe = bridge.onWhisperDownloadProgress?.((value) => progress.setState(() => value));
    try {
      if (await bridge.installWhisperSmall(document.documentElement.lang)) {
        await client.invalidateQueries({ queryKey: ['model-catalogue'] });
        onInstalled?.();
      }
    } catch {
      toast.error(t('modelInstall.failed'));
    } finally {
      unsubscribe?.();
      progress.setState(() => null);
    }
  };

  if (model?.installed) return <p role="status">{t('modelInstall.ready')}</p>;
  if (percent !== null) return <p role="status">{t('modelInstall.downloadingPct', { pct: percent })}</p>;
  return (
    <Button type="button" size="sm" onClick={() => void install()} disabled={!bridge?.installWhisperSmall}>
      <DownloadIcon />
      {t('referenceAsr.install', { label: 'Whisper small', size: model?.size_gb ?? 1 })}
    </Button>
  );
}
