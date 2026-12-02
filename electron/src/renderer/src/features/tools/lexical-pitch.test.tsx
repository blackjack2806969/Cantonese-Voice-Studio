import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ json: vi.fn(), fetch: vi.fn() }));
vi.mock('@/lib/api/client', () => ({ API_BASE: '/api', apiJson: mock.json, apiFetch: mock.fetch, describeError: String }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
import { LexicalPitch } from './lexical-pitch';
const data = { id: 'test', take: 'source', duration: 1, times: [.1, .2], f0: [150, 150], waveform: [[-.2, .2]], range_hz: [100, 220], audio_url: '/source' };
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.clearAllMocks(); localStorage.clear(); });
it('imports, edits a tone, exports, and undoes from the immutable original', async () => {
  mock.json.mockResolvedValue(data);
  mock.fetch.mockImplementation(async () => ({ blob: async () => new Blob(['audio']) }));
  URL.createObjectURL = vi.fn(() => 'blob:audio'); URL.revokeObjectURL = vi.fn();
  const view = render(<LexicalPitch />);
  fireEvent.change(view.container.querySelector('input[type=file]')!, { target: { files: [new File(['wave'], 'ref.wav')] } });
  await screen.findByText('55');
  await waitFor(() => expect(screen.getByText('55')).not.toBeDisabled());
  fireEvent.click(screen.getByText('25'));
  await waitFor(() => expect(mock.json).toHaveBeenCalledWith('/tools/lexical-pitch/test/render', expect.objectContaining({ body: expect.stringContaining('"tone":"25"') })));
  await waitFor(() => expect(screen.getByText('tone.undo')).not.toBeDisabled());
  fireEvent.click(screen.getByText('tone.undo'));
  await waitFor(() => expect(mock.json).toHaveBeenLastCalledWith('/tools/lexical-pitch/test/render', expect.objectContaining({ body: '{"edits":[]}' })));
  await screen.findByText('tone.export');
  expect(JSON.parse(localStorage.getItem('cantonese-tone-project')!)).toEqual({ id: 'test', edits: [] });
});
it('shows failed import without replacing the project', async () => {
  mock.json.mockRejectedValue(new Error('invalid recording'));
  const view = render(<LexicalPitch />);
  fireEvent.change(view.container.querySelector('input[type=file]')!, { target: { files: [new File(['bad'], 'bad.wav')] } });
  expect(await screen.findByRole('alert')).toHaveTextContent('invalid recording');
  expect(localStorage.getItem('cantonese-tone-project')).toBeNull();
});
it('opens the requested take even when the last project is a different recording', async () => {
  localStorage.setItem('cantonese-tone-project', JSON.stringify({ id: 'other', edits: [] }));
  mock.json.mockResolvedValue(data);
  mock.fetch.mockImplementation(async () => ({ blob: async () => new Blob(['audio']) }));
  URL.createObjectURL = vi.fn(() => 'blob:audio'); URL.revokeObjectURL = vi.fn();
  render(<LexicalPitch sessionId="test" />);
  await screen.findByText('tone.export');
  expect(mock.json).toHaveBeenCalledWith('/tools/lexical-pitch/test', expect.anything());
  expect(JSON.parse(localStorage.getItem('cantonese-tone-project')!)).toEqual({ id: 'test', edits: [] });
});

async function openPlayback() {
  mock.json.mockResolvedValue(data);
  mock.fetch.mockImplementation(async () => ({ blob: async () => new Blob(['audio']) }));
  URL.createObjectURL = vi.fn(() => 'blob:audio');
  URL.revokeObjectURL = vi.fn();
  const view = render(<LexicalPitch sessionId="test" />);
  const selection = await screen.findByRole('button', { name: 'tone.play_selection' });
  await waitFor(() => expect(selection).toBeEnabled());
  const attachPlayer = (label: string) => {
    const media = screen.getByLabelText(label) as HTMLAudioElement;
    let paused = true;
    vi.spyOn(media, 'paused', 'get').mockImplementation(() => paused);
    vi.spyOn(media, 'play').mockImplementation(async () => {
      if (!paused) return;
      paused = false;
      fireEvent.play(media);
    });
    vi.spyOn(media, 'pause').mockImplementation(() => {
      if (paused) return;
      paused = true;
      fireEvent.pause(media);
    });
    return media;
  };
  const before = attachPlayer('tone.before');
  const after = attachPlayer('tone.after');
  const frames = new Map<number, FrameRequestCallback>();
  let frameId = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => {
    frames.set(++frameId, callback);
    return frameId;
  });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
  const advance = (media: HTMLAudioElement, time: number) => {
    expect(frames.size).toBe(1);
    const [id, callback] = [...frames][0];
    frames.delete(id);
    media.currentTime = time;
    act(() => callback(16));
  };
  const graph = screen.getByRole('img', { name: 'tone.graph' });
  const head = graph.querySelector('[data-slot="pitch-playhead"]');
  return { view, before, after, frames, advance, graph, head, selection };
}

it('syncs to the playing audio clock, switches Before/After at the same time and cleans up', async () => {
  const { view, before, after, frames, advance, head } = await openPlayback();
  fireEvent.keyDown(screen.getByLabelText('tone.start'), { code: 'Space' });
  expect(before.play).not.toHaveBeenCalled();
  fireEvent.keyDown(window, { code: 'Space' });
  advance(before, 0.31);
  expect(head).toHaveAttribute('transform', 'translate(310 0)');

  await act(async () => { await after.play(); });
  expect(before.paused).toBe(true);
  expect(after.currentTime).toBe(0.31);
  advance(after, 0.62);
  expect(head).toHaveAttribute('transform', 'translate(620 0)');
  fireEvent.keyDown(window, { code: 'Space' });
  expect(after.paused).toBe(true);
  expect(frames.size).toBe(0);

  await act(async () => { await before.play(); });
  expect(before.currentTime).toBe(0.62);
  view.unmount();
  expect(before.paused).toBe(true);
  expect(frames.size).toBe(0);
  fireEvent.keyDown(window, { code: 'Space' });
  expect(before.play).toHaveBeenCalledTimes(2);
});

it('seeks at the same graph coordinates when zoomed, scrolled and resized, and auditions a selected region', async () => {
  const { before, advance, frames, graph, head, selection } = await openPlayback();
  vi.stubGlobal('PointerEvent', MouseEvent);
  graph.setPointerCapture = vi.fn();
  const bounds = vi.spyOn(graph, 'getBoundingClientRect');
  const setBounds = (left: number, width: number) => {
    bounds.mockReturnValue({ left, width, top: 0, height: 310 } as DOMRect);
  };
  const pointer = (target: Element, from: number, to: number, y = 200) => {
    fireEvent.pointerDown(target, { button: 0, clientX: from, clientY: y });
    if (from !== to) fireEvent.pointerMove(graph, { clientX: to, clientY: y });
    fireEvent.pointerUp(graph, { clientX: to, clientY: y });
  };

  setBounds(100, 800);
  pointer(graph, 300, 300);
  expect(before.currentTime).toBe(0.25);
  fireEvent.change(screen.getByLabelText('tone.zoom'), { target: { value: '4' } });
  expect(graph).toHaveStyle({ width: '400%' });
  setBounds(-200, 1600);
  pointer(graph, 200, 200);
  expect(before.currentTime).toBe(0.25);
  expect(head).toHaveAttribute('transform', 'translate(250 0)');

  pointer(graph, 120, 760);
  expect(before.currentTime).toBe(0.25);
  expect(screen.getByLabelText('tone.start')).toHaveValue(0.2);
  expect(screen.getByLabelText('tone.end')).toHaveValue(0.6);
  fireEvent.click(screen.getByRole('button', { name: 'tone.points' }));
  const point = graph.querySelector('[data-point="0"]')!;
  pointer(point, 120, 180, 140);
  expect(screen.getByLabelText('tone.point 1 Hz')).not.toHaveValue(148);
  expect(screen.getByLabelText('tone.start')).toHaveValue(0.2);
  expect(before.currentTime).toBe(0.25);

  fireEvent.click(selection);
  expect(before.currentTime).toBe(0.2);
  advance(before, 0.61);
  expect(before.paused).toBe(true);
  expect(before.currentTime).toBe(0.6);
  expect(head).toHaveAttribute('transform', 'translate(600 0)');
  expect(frames.size).toBe(0);
});
