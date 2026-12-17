import { Redirect } from 'expo-router';
import { useOnboardingComplete } from '@/database/DatabaseProvider';

/**
 * Entry route. The database is already open by the time this renders —
 * DatabaseProvider holds the tree until it is ready or has failed.
 */
export default function Index() {
  const onboarded = useOnboardingComplete();
  return <Redirect href={onboarded ? '/(tabs)' : '/onboarding'} />;
}
