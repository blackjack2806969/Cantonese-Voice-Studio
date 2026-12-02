import { useCloneSetting } from '@/lib/store/clone-settings';
import { useTtsReadiness } from './use-tts-readiness';
import { isCantoneseStudio } from '@/lib/cantonese-studio';

export function useCloneDemo() {
  const profile = useCloneSetting('selectedProfileId');
  const readiness = useTtsReadiness();
  return !isCantoneseStudio() && profile === 'demo0001' && readiness === 'engine';
}
