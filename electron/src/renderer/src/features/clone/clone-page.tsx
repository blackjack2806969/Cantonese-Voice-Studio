import { SidebarToggle } from '@/components/app-shell/sidebar-toggle';
import { EditProfile } from './edit-profile';
import { ProfileAvatar } from '@/components/profile-avatar';
import { VoiceSetup } from './voice-setup';
import { useReferenceTranscript } from '@/hooks/use-reference-transcript';
import { useEngines } from '@/hooks/use-engines';
import { engineTrimsReference } from '@/lib/reference-usage';
import { setWorkspace, useWorkspace } from '@/lib/store/workspace';
import { openTake, useSelectedTake } from '@/lib/store/takes';
import { TakeDetails } from './take-details';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from '@tanstack/react-router';
import { HistoryIcon, AudioLinesIcon, ChevronDownIcon, PanelLeftCloseIcon, PanelLeftOpenIcon, PencilIcon, SearchIcon, UsersRoundIcon } from 'lucide-react';
import { isMac } from '@/components/bridge';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { LogSettings } from '@/features/settings/log-settings';
import { WorkspacePane } from '@/components/workspace-pane';
import { useProfiles } from '@/hooks/use-profiles';
import { setCloneSetting, useCloneSetting } from '@/lib/store/clone-settings';
import { useReference } from '@/lib/store/reference';
import { EngineSetupNotice, useEngineSetup } from '@/components/engine-notice';
import { useGenerateClone, type TakeCount } from '@/hooks/use-generate';
import { ActionBar } from './action-bar';
import { OutputPanel } from './output-panel';
import { ReferencePanel, SaveProfileForm } from './reference-panel';
import { ScriptPanel } from './script-panel';
import { useCloneDemo } from '@/hooks/use-clone-demo';
import { runRendererTask } from '@/lib/global-error-recovery';
import { SynthesisDock } from '@/components/synthesis-dock';
import { isSynthesizeShortcut } from './synthesize-shortcut';
import { useModelCatalogue } from '@/features/settings/model-catalogue-query';
import { ModelLicense } from '@/features/settings/model-license';
import { isCantoneseStudio } from '@/lib/cantonese-studio';
import { RecentTakes } from './voices-sidebar';
import { GenerationQueue } from './generation-queue';
import { SectionLabel } from './section-label';

const DEMO_PROFILE_ID = 'demo0001';
const DEMO_PROMPTED_KEY = 'omnivoice.demoClonePrompted';
const SAVED_VOICES_COLLAPSED_KEY = 'voicestudio.clone.saved-voices-collapsed';

export function ClonePage() {
  const { t } = useTranslation();
  const focused = isCantoneseStudio();
  const navigate = useNavigate();
  const selectedTake = useSelectedTake();
  const { generate, isGenerating } = useGenerateClone();
  const [takeCount, setTakeCount] = useState<TakeCount>(1);
  const [voicesCollapsed, setVoicesCollapsed] = useState(() => {
    try {
      return focused && localStorage.getItem(SAVED_VOICES_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const demo = useCloneDemo();
  // One setup for the notice and the composer: choosing a voice swaps one for
  // the other, and a download must keep its progress and Cancel across that.
  const setup = useEngineSetup('clone');
  const catalogue = useModelCatalogue({ enabled: setup.omnivoice });
  const omniVoice = catalogue.data?.models.find((model) => model.repo_id === 'k2-fsa/OmniVoice');
  const { panel, editingProfileId } = useWorkspace();
  const setPanel = (panel: 'voice' | null) => setWorkspace({ panel });
  const setLibraryTab = (libraryTab: 'voices' | 'takes') => setWorkspace({ libraryTab });
  useEffect(() => {
    if (selectedTake) setWorkspace({ panel: null });
  }, [selectedTake]);

  const profiles = useProfiles();
  const editingProfile = profiles.data?.find((profile) => profile.id === editingProfileId);
  const selectedId = useCloneSetting('selectedProfileId');
  const text = useCloneSetting('text');
  const reference = useReference();
  const { activeTts } = useEngines('tts');
  const transcription = useReferenceTranscript(selectedId ? null : reference.file, {
    skip: engineTrimsReference(activeTts, reference.durationSeconds),
  });
  const selectedVoice = profiles.data?.find(
    (profile) => profile.id === selectedId && profile.kind === 'clone' && profile.ref_audio_path,
  );
  const hasVoice = selectedId ? Boolean(selectedVoice) : Boolean(reference.file?.size);
  const [changingVoice, setChangingVoice] = useState(false);
  const [showDemoCoachmark, setShowDemoCoachmark] = useState(false);
  const [skippedFile, setSkippedFile] = useState<File | null>(null);
  const savingUpload =
    !selectedId && Boolean(reference.file) && reference.file !== skippedFile && !changingVoice;
  const choosingVoice = !hasVoice || changingVoice;

  useEffect(() => {
    if (selectedId !== DEMO_PROFILE_ID) {
      setShowDemoCoachmark(false);
      return;
    }
    if (text || demoWasPrompted()) return;
    setCloneSetting('text', t('demo.clone_prompt'));
    setShowDemoCoachmark(true);
    try {
      localStorage.setItem(DEMO_PROMPTED_KEY, '1');
    } catch {
      // The current session still receives guidance when storage is unavailable.
    }
  }, [selectedId, t, text]);
  const previousVoice = useRef({
    id: selectedId,
    file: reference.file,
    ready: hasVoice,
  });
  const focusScript = () =>
    requestAnimationFrame(() =>
      document.querySelector<HTMLTextAreaElement>('[data-clone-script]')?.focus(),
    );
  const finishChoice = () => {
    setChangingVoice(false);
    setWorkspace({ panel: null });
    focusScript();
  };
  useEffect(() => {
    const previous = previousVoice.current;
    if (
      hasVoice &&
      (!previous.ready || previous.id !== selectedId || previous.file !== reference.file)
    ) {
      setChangingVoice(false);
      setWorkspace({ panel: null });
      if (selectedId) focusScript();
    }
    previousVoice.current = {
      id: selectedId,
      file: reference.file,
      ready: hasVoice,
    };
  }, [hasVoice, selectedId, reference.file]);
  const wasGenerating = useRef(false);
  const takesScroll = useRef<HTMLDivElement>(null);
  if (isGenerating) wasGenerating.current = true;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        !(event.target instanceof HTMLElement && event.target.closest('[role=dialog], [role=menu]'))
      ) {
        openTake(null);
        setWorkspace({ panel: null, editingProfileId: null });
        return;
      }
      if (!isSynthesizeShortcut(event)) return;
      if (demo || event.defaultPrevented) return;
      if (event.target instanceof HTMLElement && event.target.closest('[role="dialog"], aside'))
        return;
      event.preventDefault();
      void generate(focused ? takeCount : 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [demo, focused, generate, panel, takeCount]);

  const licence = setup.omnivoice && (
    <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <span>{t('engines.omnivoice_license')}</span>
      {omniVoice && (
        <ModelLicense
          repoId={omniVoice.repo_id}
          label="OmniVoice"
          info={omniVoice.license_info}
          acceptance={omniVoice.license_acceptance}
        />
      )}
    </div>
  );
  const script = (
    <ScriptPanel
      compact={focused}
      voiceName={selectedVoice?.name}
      coachmark={showDemoCoachmark ? t('demo.clone_coachmark') : undefined}
      onUserEdit={() => setShowDemoCoachmark(false)}
    />
  );
  const inspector = editingProfile ? (
    <WorkspacePane
      layout="editor"
      title={t('paneActions.edit')}
      icon={PencilIcon}
      onClose={() => setWorkspace({ editingProfileId: null })}
      className={focused ? 'absolute inset-y-0 right-0 z-30' : undefined}
    >
      <EditProfile
        key={editingProfile.id}
        profile={editingProfile}
        onDone={() => setWorkspace({ editingProfileId: null })}
      />
    </WorkspacePane>
  ) : selectedTake ? (
    <WorkspacePane
      title={t('clone.history_title')}
      icon={HistoryIcon}
      onClose={() => openTake(null)}
      className={focused ? 'absolute inset-y-0 right-0 z-30' : undefined}
    >
      <TakeDetails key={selectedTake.id} item={selectedTake} />
    </WorkspacePane>
  ) : null;
  const liveStatus = (
    <div className="sr-only" role="status" aria-live="polite">
      {isGenerating
        ? t('clone.generating_status')
        : wasGenerating.current
          ? t('clone.generating_done_status')
          : null}
    </div>
  );

  if (focused) {
    return (
      <div className="cantonese-clone-workspace flex h-full min-h-0 flex-col overflow-hidden">
        <header className="workspace-titlebar flex shrink-0 items-center gap-2 border-b border-border/55 px-4">
          <SidebarToggle />
          <h1 className="truncate text-sm font-medium">{t('clone.title')}</h1>
          <Dialog>
            <DialogTrigger render={<Button variant="ghost" size="sm" className="ms-auto" />}>
              {t('backend.show_log')}
            </DialogTrigger>
            <DialogContent className="flex h-[min(70vh,42rem)] flex-col sm:max-w-3xl">
              <DialogTitle>{t('settings.logs')}</DialogTitle>
              <div className="@container min-h-0 flex-1">
                <LogSettings />
              </div>
            </DialogContent>
          </Dialog>
        </header>
        <div className="relative grid min-h-0 flex-1 grid-cols-[var(--saved-voices-width)_minmax(0,1fr)_clamp(14rem,32%,24rem)] overflow-hidden"
          style={{ '--saved-voices-width': voicesCollapsed ? '40px' : 'clamp(8rem, 19%, 14rem)' } as React.CSSProperties}>
          <aside aria-label={t('clone.saved_profiles')} className="flex min-h-0 min-w-0 flex-col border-e border-border/55 bg-sidebar/45">
            <div className="flex min-h-11 items-center gap-1 px-1">
              {!voicesCollapsed && <h2 className="flex min-w-0 flex-1 items-center gap-2 ps-2 text-sm font-semibold">
                <UsersRoundIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="truncate">{t('clone.saved_profiles')}</span>
              </h2>}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="shrink-0"
                aria-label={t('clone.toggle_saved_voices')}
                title={t('clone.toggle_saved_voices')}
                aria-expanded={!voicesCollapsed}
                aria-controls="clone-saved-voices"
                onClick={() => {
                  setVoicesCollapsed(!voicesCollapsed);
                  try {
                    localStorage.setItem(SAVED_VOICES_COLLAPSED_KEY, String(!voicesCollapsed));
                  } catch {
                    // The sidebar can still toggle without persistent storage.
                  }
                }}
              >
                {voicesCollapsed ? <PanelLeftOpenIcon aria-hidden="true" /> : <PanelLeftCloseIcon aria-hidden="true" />}
              </Button>
            </div>
            <div id="clone-saved-voices" className={voicesCollapsed ? 'hidden' : 'contents'}>
              <VoiceSetup compact onChosen={finishChoice} />
            </div>
          </aside>
          <section aria-label={t('clone.title')} className="flex min-h-0 min-w-0 flex-col">
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
              {script}
              <section aria-label={t('clone.reference_audio')} className="shrink-0 space-y-2 rounded-lg border border-border/55 p-3">
                <SectionLabel>
                  <AudioLinesIcon aria-hidden="true" />
                  {t('clone.reference_audio')}
                </SectionLabel>
                <ReferencePanel compact transcription={transcription} />
              </section>
              {licence}
            </div>
            <div className="shrink-0 border-t border-border/55 bg-background p-3">
              <ActionBar setup={setup} takeCount={takeCount} onTakeCountChange={setTakeCount} workspace />
            </div>
          </section>
          <aside aria-label={t('tone.history')} className="flex min-h-0 min-w-0 flex-col border-s border-border/55 bg-sidebar/45">
            <div className="flex items-center justify-between gap-1 px-3 py-2">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <HistoryIcon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                {t('clone.history_title')}
              </h2>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => runRendererTask('Open take history', () => navigate({ to: '/history' }))}
              >
                {t('tone.history')}
              </Button>
            </div>
            <div ref={takesScroll} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <OutputPanel compact />
              <GenerationQueue className="m-2" workspace />
              <RecentTakes
                scrollRef={takesScroll}
                selectedId={selectedTake?.id}
                onOpen={openTake}
                workspace
              />
            </div>
          </aside>
          {inspector}
        </div>
        {liveStatus}
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 overflow-hidden">
      <div className="flex min-w-0 flex-1">
        <section className="flex min-w-0 flex-1 flex-col">
          <header
            className={cn(
              'workspace-titlebar flex shrink-0 items-center justify-between gap-3 px-5',
              !editingProfile &&
                !selectedTake &&
                (!panel || choosingVoice) &&
                !isMac() &&
                'native-controls-right',
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <SidebarToggle />
              <h1 className="truncate text-sm font-medium">{t('clone.title')}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t('preferences.search')}
                title="Ctrl/Cmd + K"
                onClick={() => window.dispatchEvent(new Event('voicestudio:commands'))}
              >
                <SearchIcon />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setLibraryTab('takes');
                  setWorkspace({ libraryOpen: true });
                }}
              >
                <HistoryIcon data-icon="inline-start" />
                {t('clone.history_title')}
              </Button>
            </div>
          </header>
          <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-5 overflow-y-auto px-6 pt-6 pb-4">
            {licence}
            {/* With the composer on screen, its primary action is the setup instead. */}
            {(choosingVoice || savingUpload || demo) && !isGenerating && (
              <EngineSetupNotice setup={setup} />
            )}
            {choosingVoice ? (
              <VoiceSetup
                onChosen={finishChoice}
                onBack={
                  hasVoice
                    ? finishChoice
                    : () => runRendererTask('Leave voice selection', () => navigate({ to: '/' }))
                }
              />
            ) : savingUpload && reference.file ? (
              <div className="w-full space-y-5">
                <SaveProfileForm
                  key={reference.file.name + reference.file.lastModified}
                  file={reference.file}
                  transcribing={transcription.state === 'busy'}
                  onDone={() => {
                    setSkippedFile(reference.file);
                    finishChoice();
                  }}
                />
                <ReferencePanel hideSave transcription={transcription} />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <Button
                    variant="ghost"
                    aria-label={t('cloneFlow.change_voice')}
                    className="h-12 min-w-0 justify-start gap-2.5 px-0 hover:bg-transparent"
                    onClick={() => {
                      openTake(null);
                      setChangingVoice(true);
                      setPanel(null);
                    }}
                  >
                    <ProfileAvatar
                      name={selectedVoice?.name ?? ''}
                      imageUrl={selectedVoice?.image_url}
                    />
                    <span className="shrink-0 font-normal text-muted-foreground">
                      {t('clone.voice_kicker')} <span aria-hidden="true">·</span>
                    </span>
                    <span className="max-w-60 truncate font-semibold">
                      {selectedVoice?.name ?? t('cloneFlow.voice_sample')}
                    </span>
                    <ChevronDownIcon className="text-muted-foreground" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="font-normal text-muted-foreground hover:text-foreground"
                    aria-expanded={panel === 'voice'}
                    onClick={() => {
                      openTake(null);
                      setWorkspace({ editingProfileId: null });
                      setPanel(panel === 'voice' ? null : 'voice');
                    }}
                  >
                    <AudioLinesIcon />
                    {t('cloneFlow.voice_sample')}
                  </Button>
                </div>
                {script}
              </>
            )}
          </div>
          {((!choosingVoice && !savingUpload) || isGenerating) && (
            <SynthesisDock output={<OutputPanel />}>
              <div className="mx-auto w-full max-w-4xl px-6 pb-4">
                <div className="glass-panel composer-surface rounded-xl border border-border/60 bg-muted/30 p-2.5 shadow-[0_2px_12px_rgb(0_0_0/4%)]">
                  <ActionBar setup={setup} />
                </div>
              </div>
            </SynthesisDock>
          )}
        </section>
        {inspector}
        {!editingProfile && panel && !choosingVoice && !savingUpload && (
          <WorkspacePane
            collapsible
            title={t('cloneFlow.voice_sample')}
            icon={AudioLinesIcon}
            onClose={() => setPanel(null)}
          >
            <ReferencePanel transcription={transcription} />
          </WorkspacePane>
        )}
      </div>
      {liveStatus}
    </div>
  );
}

function demoWasPrompted(): boolean {
  try {
    return localStorage.getItem(DEMO_PROMPTED_KEY) === '1';
  } catch {
    return false;
  }
}
