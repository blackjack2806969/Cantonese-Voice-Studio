import { DragAudioButton } from '@/components/drag-audio-button';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { claimPlayback } from '@/lib/audio/playback';
import { API_BASE, apiFetch, apiJson, describeError } from '@/lib/api/client';

type Point = { time: number; hz: number };
type Edit = { start: number; end: number; semitones: number; tone?: string; points: Point[] };
type AudioData = {
  id: string; take: string; duration: number; sample_rate: number;
  times: number[]; f0: number[]; waveform: [number, number][];
  range_hz: [number, number]; audio_url: string;
};
const base = '/tools/lexical-pitch';
const savedKey = 'cantonese-tone-project';

export function importPitchAudio(file: Blob, name: string, signal?: AbortSignal) {
  const form = new FormData();
  form.append('file', file, name);
  return apiJson<AudioData>(base + '/import', { method: 'POST', body: form, signal });
}

function renderPitch(id: string, edits: Edit[], signal?: AbortSignal) {
  return apiJson<AudioData>(`${base}/${id}/render`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ edits }), signal,
  });
}

export function LexicalPitch({
  sessionId,
  showTitle = true,
  onManualOpen,
}: {
  sessionId?: string;
  showTitle?: boolean;
  onManualOpen?: () => void;
} = {}) {
  const { t } = useTranslation();
  const [source, setSource] = useState<AudioData | null>(null);
  const [audio, setAudio] = useState<AudioData | null>(null);
  const [edits, setEdits] = useState<Edit[]>([]);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(0.5);
  const [shift, setShift] = useState(0);
  const [points, setPoints] = useState<Point[]>([]);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(Boolean(sessionId));
  const [beforeUrl, setBeforeUrl] = useState('');
  const [afterUrl, setAfterUrl] = useState('');
  const active = useRef(false);
  const drag = useRef<{ id: number; anchor: number; clientX: number; point?: number; selecting: boolean } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const beforePlayer = useRef<HTMLAudioElement>(null);
  const afterPlayer = useRef<HTMLAudioElement>(null);
  const playhead = useRef<SVGLineElement>(null);
  const player = useRef<HTMLAudioElement | null>(null);
  const frame = useRef<number | null>(null);
  const selectionEnd = useRef<number | null>(null);
  const releasePlayback = useRef<(() => void) | null>(null);
  const duration = audio?.duration || 1;

  const draw = useCallback((time: number) => {
    const x = Math.max(0, Math.min(1, time / duration)) * 1000;
    playhead.current?.setAttribute('transform', `translate(${x} 0)`);
  }, [duration]);
  const stopClock = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    releasePlayback.current?.();
    releasePlayback.current = null;
  }, []);
  const currentPlayer = useCallback(() => player.current ??
    (beforePlayer.current?.hasAttribute('src') ? beforePlayer.current : afterPlayer.current), []);

  const sync = useCallback((media: HTMLAudioElement) => {
    if (media !== player.current) return;
    const endAt = selectionEnd.current;
    if (endAt !== null && media.currentTime >= endAt) {
      selectionEnd.current = null;
      media.pause();
      media.currentTime = endAt;
      stopClock();
    }
    draw(media.currentTime);
  }, [draw, stopClock]);

  function playStarted(media: HTMLAudioElement) {
    if (media.paused) return;
    stopClock();
    const previous = player.current;
    player.current = media;
    if (previous && previous !== media) {
      media.currentTime = previous.currentTime;
      previous.pause();
    }
    releasePlayback.current = claimPlayback(() => media.pause(), 'lexical-pitch');
    const tick = () => {
      frame.current = null;
      sync(media);
      if (!media.paused && !media.ended && player.current === media)
        frame.current = requestAnimationFrame(tick);
    };
    tick();
  }

  function playStopped(media: HTMLAudioElement) {
    if (media !== player.current || (!media.paused && !media.ended)) return;
    stopClock();
    if (media.ended) selectionEnd.current = null;
    draw(media.currentTime);
  }

  function seek(time: number) {
    const media = currentPlayer();
    if (!media?.hasAttribute('src')) return;
    selectionEnd.current = null;
    player.current = media;
    media.currentTime = time;
    draw(media.currentTime);
  }

  const hasSelection = Boolean(audio && Number.isFinite(start) && Number.isFinite(end) &&
    start >= 0 && end <= duration && end - start >= 0.04);
  function playSelection() {
    const media = currentPlayer();
    if (!hasSelection || !media?.hasAttribute('src')) return;
    seek(start);
    selectionEnd.current = end;
    void media.play().catch(() => { selectionEnd.current = null; });
  }

  useEffect(() => {
    const before = beforePlayer.current;
    const after = afterPlayer.current;
    draw(0);
    return () => {
      stopClock();
      player.current = null;
      selectionEnd.current = null;
      if (before && !before.paused) before.pause();
      if (after && !after.paused) after.pause();
    };
  }, [beforeUrl, afterUrl, draw, stopClock]);

  useEffect(() => {
    const onSpace = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.defaultPrevented || event.repeat ||
          event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.target instanceof Element &&
          (event.target.closest('input, textarea, select, button, audio, [role="dialog"], [role="textbox"]') ||
           (event.target instanceof HTMLElement && event.target.isContentEditable))) return;
      const media = currentPlayer();
      if (!media?.hasAttribute('src')) return;
      event.preventDefault();
      if (media.paused) void media.play().catch(() => {});
      else media.pause();
    };
    window.addEventListener('keydown', onSpace);
    return () => window.removeEventListener('keydown', onSpace);
  }, [currentPlayer]);

  const setProject = useCallback((original: AudioData, edited: AudioData, next: Edit[]) => {
    setSource(original); setAudio(edited); setEdits(next); setPoints([]);
    setStart(0); setEnd(Math.min(0.5, original.duration)); setShift(0); setZoom(1);
    localStorage.setItem(savedKey, JSON.stringify({ id: original.id, edits: next }));
  }, []);

  const reopen = useCallback(async (id?: string, signal?: AbortSignal) => {
    const saved = JSON.parse(localStorage.getItem(savedKey) || 'null');
    const target = id ?? saved?.id;
    if (!target) return;
    const original = await apiJson<AudioData>(`${base}/${encodeURIComponent(target)}`, { signal });
    const next: Edit[] = saved?.id === target ? saved.edits : [];
    const edited = next.length ? await renderPitch(original.id, next, signal) : original;
    if (!signal?.aborted) setProject(original, edited, next);
  }, [setProject]);

  useEffect(() => {
    if (!sessionId) return;
    setBusy(true);
    setError('');
    const request = new AbortController();
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(45_000)]);
    void reopen(sessionId, signal)
      .catch(error => { if (!request.signal.aborted) setError(describeError(error)); })
      .finally(() => { if (!request.signal.aborted) setBusy(false); });
    return () => request.abort();
  }, [reopen, sessionId]);

  useEffect(() => {
    let disposed = false;
    let before = ''; let after = '';
    setBeforeUrl(''); setAfterUrl('');
    if (source && audio) {
      void Promise.all([apiFetch(source.audio_url), apiFetch(audio.audio_url)])
        .then(async responses => Promise.all(responses.map(r => r.blob())))
        .then(([a, b]) => {
          if (disposed) return;
          before = URL.createObjectURL(a); after = URL.createObjectURL(b);
          setBeforeUrl(before); setAfterUrl(after);
        }).catch(e => { if (!disposed) setError(describeError(e)); });
    }
    return () => { disposed = true; URL.revokeObjectURL(before); URL.revokeObjectURL(after); };
  }, [source, audio]);

  async function run(work: () => Promise<void>) {
    if (active.current) return;
    active.current = true; setBusy(true); setError('');
    try { await work(); } catch (e) { setError(describeError(e)); }
    finally { active.current = false; setBusy(false); }
  }
  async function render(id: string, next: Edit[]) {
    const data = await renderPitch(id, next);
    setAudio(data); setEdits(next); setPoints([]);
    localStorage.setItem(savedKey, JSON.stringify({ id, edits: next }));
  }
  const valid = audio && Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= audio.duration && end - start >= 0.04 && Number.isFinite(shift) && Math.abs(shift) <= 12;
  function apply(tone?: string) {
    if (!valid || !source) return;
    void run(() => render(source.id, [...edits, { start, end, semitones: shift, tone, points: tone ? [] : points }]));
  }
  const high = 600;
  const x = (time: number) => time / duration * 1000;
  const y = (hz: number) => 285 - (Math.log2(hz / 60) / Math.log2(high / 60)) * 160;
  function position(event: React.PointerEvent) {
    const rect = svg.current!.getBoundingClientRect();
    return {
      time: Math.max(0, Math.min(duration, (event.clientX - rect.left) / rect.width * duration)),
      hz: Math.max(60, Math.min(600, 60 * 2 ** ((285 - (event.clientY - rect.top) / rect.height * 310) / 160 * Math.log2(high / 60)))),
    };
  }
  function updatePoint(index: number, hz: number) {
    setPoints(current => current.map((p, i) => i === index ? { ...p, hz: Math.round(hz) } : p));
  }
  return <div className="mx-auto max-w-5xl space-y-5">
    {showTitle && <h2 className="text-lg font-medium">{t('tone.title')}</h2>}
    <p className="text-sm text-muted-foreground">{t('tone.help')}</p>
    <div className="flex flex-wrap gap-3">
      <label className="space-y-1 text-sm">{t('tone.import')}
        <Input type="file" accept=".wav,.mp3,.m4a" disabled={busy} onChange={event => {
          const file = event.target.files?.[0]; if (!file) return;
          void run(async () => {
            const data = await importPitchAudio(file, file.name);
            setProject(data, data, []);
            onManualOpen?.();
          });
        }} />
      </label>
      <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
        await reopen();
        onManualOpen?.();
      })}>{t('tone.restore')}</Button>
    </div>
    {audio && <>
      <label className="flex items-center gap-3 text-sm">{t('tone.zoom')}
        <input aria-label={t('tone.zoom')} type="range" min="1" max="8" step="0.5" value={zoom} onChange={e => setZoom(Number(e.target.value))} />{zoom}×
      </label>
      <div className="overflow-x-auto rounded-lg border">
        <svg ref={svg} viewBox="0 0 1000 310" preserveAspectRatio="none" style={{ width: `${zoom * 100}%`, height: 310, touchAction: 'none' }}
          role="img" aria-label={t('tone.graph')}
          onPointerDown={event => {
            if (busy || drag.current || event.button !== 0) return;
            const p = position(event);
            const point = (event.target as Element).getAttribute('data-point');
            drag.current = {
              id: event.pointerId, anchor: p.time, clientX: event.clientX, selecting: false,
              ...(point !== null ? { point: Number(point) } : {}),
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            const gesture = drag.current;
            if (!gesture || gesture.id !== event.pointerId) return;
            const p = position(event);
            if (gesture.point !== undefined) updatePoint(gesture.point, p.hz);
            else if (gesture.selecting || Math.abs(event.clientX - gesture.clientX) >= 4) {
              if (!gesture.selecting) setPoints([]);
              gesture.selecting = true;
              setStart(Math.min(gesture.anchor, p.time)); setEnd(Math.max(gesture.anchor, p.time));
            }
          }}
          onPointerUp={event => {
            const gesture = drag.current;
            if (!gesture || gesture.id !== event.pointerId) return;
            drag.current = null;
            if (gesture.point === undefined && !gesture.selecting) seek(position(event).time);
          }}
          onLostPointerCapture={event => { if (drag.current?.id === event.pointerId) drag.current = null; }}
          onPointerCancel={event => { if (drag.current?.id === event.pointerId) drag.current = null; }}>
          <rect x={x(start)} y="0" width={Math.max(0, x(end - start))} height="310" fill="currentColor" opacity="0.08" />
          <path d={audio.waveform.map(([lo, hi], i) => `M${i / audio.waveform.length * 1000},${55 - hi * 48}V${55 - lo * 48}`).join(' ')} stroke="currentColor" opacity="0.6" />
          {[100, 200, 300].map(hz => <g key={hz}><path d={`M0,${y(hz)}H1000`} stroke="currentColor" opacity="0.12" /><text x="4" y={y(hz) - 3} fill="currentColor" fontSize="11">{hz} Hz</text></g>)}
          <path d={audio.times.map((time, i) => audio.f0[i] > 0 ? `${i && audio.f0[i - 1] > 0 ? 'L' : 'M'}${x(time)},${y(audio.f0[i])}` : '').join(' ')} stroke="#0d9488" fill="none" strokeWidth="2" />
          {points.length > 0 && <path d={points.map((p, i) => `${i ? 'L' : 'M'}${x(p.time)},${y(p.hz)}`).join(' ')} stroke="#d97706" fill="none" strokeWidth="2" />}
          {points.map((p, i) => <circle key={i} data-point={i} cx={x(p.time)} cy={y(p.hz)} r="7" fill="#d97706" style={{ cursor: 'ns-resize' }} />)}
          <line ref={playhead} data-slot="pitch-playhead" x1="0" x2="0" y1="0" y2="310"
            stroke="var(--primary)" strokeWidth="2" vectorEffect="non-scaling-stroke" pointerEvents="none" />
          <text x="4" y="305" fontSize="11" fill="currentColor">0 s</text><text x="930" y="305" fontSize="11" fill="currentColor">{duration.toFixed(2)} s</text>
        </svg>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {(['start', 'end', 'shift'] as const).map(key => <label className="text-sm" key={key}>{t('tone.' + key)}
          <Input type="number" step="0.01" value={key === 'start' ? start : key === 'end' ? end : shift} disabled={busy}
            onChange={e => { const value = Number(e.target.value); if (key === 'start') { setStart(value); setPoints([]); } else if (key === 'end') { setEnd(value); setPoints([]); } else setShift(value); }} />
        </label>)}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('tone.presets')}>
        {['55', '25', '33', '21', '23', '22'].map(tone => <Button key={tone} variant="outline" disabled={busy || !valid || edits.length >= 50} onClick={() => apply(tone)}>{tone}</Button>)}
        <Button variant="outline" disabled={busy || !valid} onClick={() => {
          const hz = Math.sqrt(audio.range_hz[0] * audio.range_hz[1]);
          setPoints([0, 0.5, 1].map(f => ({ time: start + f * (end - start), hz: Math.round(hz) })));
        }}>{t('tone.points')}</Button>
        <Button disabled={busy || !valid || edits.length >= 50} onClick={() => apply()}>{t('tone.apply')}</Button>
        <Button variant="outline" disabled={busy || !edits.length} onClick={() => void run(() => render(audio.id, edits.slice(0, -1)))}>{t('tone.undo')}</Button>
      </div>
      {points.map((p, i) => <label key={i} className="inline-block w-1/3 px-1 text-sm">{t('tone.point')} {i + 1} ({p.time.toFixed(2)} s)
        <Input aria-label={`${t('tone.point')} ${i + 1} Hz`} type="number" min="60" max="600" value={p.hz} disabled={busy} onChange={e => updatePoint(i, Number(e.target.value))} />
      </label>)}
      <div className="grid gap-4 sm:grid-cols-2">
        {([
          { label: 'tone.before', ref: beforePlayer, url: beforeUrl },
          { label: 'tone.after', ref: afterPlayer, url: afterUrl },
        ] as const).map(({ label, ref, url }) => (
          <div key={label}>
            <p className="mb-2 text-sm">{t(label)}</p>
            <audio ref={ref} aria-label={t(label)} controls src={url || undefined} className="w-full"
              onPlay={event => playStarted(event.currentTarget)}
              onPause={event => playStopped(event.currentTarget)}
              onEnded={event => playStopped(event.currentTarget)}
              onTimeUpdate={event => sync(event.currentTarget)}
              onSeeked={event => {
                const media = event.currentTarget;
                if (player.current === null) player.current = media;
                sync(media);
              }} />
          </div>
        ))}
      </div>
      <Button variant="outline" size="sm" disabled={!hasSelection || !beforeUrl || !afterUrl}
        onClick={playSelection}>{t('tone.play_selection')}</Button>
      {afterUrl && audio && <DragAudioButton url={API_BASE + audio.audio_url} suggestedName="cantonese-edited.wav" />}
      {afterUrl && <a className="text-sm underline" href={afterUrl} download="cantonese-edited.wav">{t('tone.export')}</a>}
    </>}
    {busy && <p role="status">{t('common.loading')}</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}
