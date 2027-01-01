import { useEffect } from 'react';
import { AccessibilityInfo } from 'react-native';
import { AppText } from './AppText';

/**
 * Why a form was not saved.
 *
 * Drawn next to Save, where the user is looking, and spoken: a screen reader
 * does not notice text appearing, so a refused save used to be silent.
 */
export function FormError({
  message,
  testID,
  caption = false,
}: {
  message: string | null | undefined;
  testID?: string;
  /** Smaller, for a message under its own field. */
  caption?: boolean;
}) {
  useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  if (!message) return null;
  return (
    <AppText variant={caption ? 'caption' : 'label'} tone="error" accessibilityRole="alert" testID={testID}>
      {message}
    </AppText>
  );
}
