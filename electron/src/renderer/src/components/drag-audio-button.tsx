import { GripVerticalIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { getBridge } from './bridge';
import { Button } from './ui/button';

export function DragAudioButton(props: { url?: string; suggestedName: string }) {
  const files = getBridge()?.files;
  if (!props.url || !files?.prepareAudioDrag || !files.startAudioDrag) return null;

  return <DragHandle
    key={props.url + '|' + props.suggestedName}
    url={props.url}
    suggestedName={props.suggestedName}
    prepare={files.prepareAudioDrag}
    start={files.startAudioDrag}
  />;
}

function DragHandle({ url, suggestedName, prepare, start }: {
  url: string;
  suggestedName: string;
  prepare: (request: { url: string; suggestedName: string }) => Promise<string>;
  start: (name: string) => void;
}) {
  const { t } = useTranslation();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<string>();
  const label = t('clone.drag_wav');

  async function prepareFile() {
    if (file || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      setFile(await prepare({ url, suggestedName }));
    } catch (error) {
      toast.error(t('clone.download_failed', { message: String(error) }));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Button type="button" variant="ghost" size="icon-sm"
    className={busy ? 'cursor-wait' : 'cursor-grab active:cursor-grabbing'}
    draggable={Boolean(file)}
    aria-label={label}
    aria-busy={busy || undefined}
    title={busy ? t('common.loading') : label}
    onPointerEnter={() => void prepareFile()}
    onPointerDown={() => void prepareFile()}
    onFocus={() => void prepareFile()}
    onDragStart={(event) => {
      event.preventDefault();
      if (file) start(file);
    }}>
    <GripVerticalIcon aria-hidden="true" />
  </Button>;
}
