import { useQueryClient } from '@tanstack/react-query';
import { useStore } from '@tanstack/react-store';
import { Store } from '@tanstack/store';
import { DownloadIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useModelCatalogue } from '@/features/settings/model-catalogue-query';
import { ModelLicense } from '@/features/settings/model-license';

const WHISPER_SMALL = 'alvanlii/whisper-small-cantonese';
const progress = new Store<number | null>(null);

export function CantoneseModelLibrary() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [choosing, setChoosing] = useState(false);
  const catalogue = useModelCatalogue();
  const folder = catalogue.data?.shared_library;
  const pick = window.voicestudio?.backend?.chooseModelLibrary;

  const choose = async (automatic: boolean) => {
    setChoosing(true);
    try {
      if (await pick?.(automatic)) {
        await Promise.all(['model-catalogue', 'engines'].map(key =>
          client.invalidateQueries({ queryKey: [key] }),
        ));
      }
    } catch {
      toast.error(t('sharedModelLibrary.failed'));
    } finally {
      setChoosing(false);
    }
  };

  return <div className="space-y-2">
    <p className="break-all text-sm">{folder || t('sharedModelLibrary.automatic')}</p>
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="sm" disabled={!pick || choosing} onClick={() => void choose(false)}>
        {t('sharedModelLibrary.choose')}
      </Button>
      {folder && <Button type="button" variant="ghost" size="sm" disabled={choosing} onClick={() => void choose(true)}>
        {t('sharedModelLibrary.reset')}
      </Button>}
    </div>
  </div>;
}

export function CantoneseWhisperSetup({ onInstalled }: { onInstalled?: () => void }) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const percent = useStore(progress);
  const catalogue = useModelCatalogue();
  const model = catalogue.data?.models.find((item) => item.repo_id === WHISPER_SMALL);
  const installed = catalogue.data?.models.filter((item) => item.role === 'ASR' && item.installed) ?? [];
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

  if (installed.length) return <ul className="space-y-2">
    {installed.map(item => <li key={item.repo_id} className="flex flex-wrap items-center gap-2 text-sm">
      <span>{item.repo_id}</span>
      <span role="status" className="text-muted-foreground">
        {t(item.shared_read_only ? 'sharedModelLibrary.readOnly' : 'modelInstall.ready')}
      </span>
      <ModelLicense repoId={item.repo_id} label={item.repo_id} info={item.license_info} acceptance={item.license_acceptance} />
    </li>)}
  </ul>;
  if (percent !== null) return <p role="status">{t('modelInstall.downloadingPct', { pct: percent })}</p>;
  if (!model) return null;
  return (
    <Button type="button" size="sm" onClick={() => void install()} disabled={!bridge?.installWhisperSmall}>
      <DownloadIcon />
      {t('referenceAsr.install', { label: 'Whisper small', size: model.size_gb })}
    </Button>
  );
}
