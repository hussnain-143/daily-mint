/**
 * Against the REAL router: what leaving a screen actually does.
 *
 * A mocked router can only prove that a function was called. Two bugs here
 * were in what the call then did to the stack.
 */
import { useState } from 'react';
import { Pressable, Text, TextInput } from 'react-native';
import { Stack, Tabs, router } from 'expo-router';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ConfirmProvider } from '@/components/ui/ConfirmDialog';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useFormGuard } from '@/hooks/useUnsavedChanges';

jest.setTimeout(30_000);

function Form() {
  const [name, setName] = useState('');
  const { release } = useFormGuard([name]);
  return (
    <>
      <TextInput testID="name" value={name} onChangeText={setName} />
      <Pressable testID="save" onPress={() => { release(); router.back(); }}><Text>Save</Text></Pressable>
    </>
  );
}
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } };

const open = (initialUrl = '/') =>
  renderRouter(
    {
      _layout: () => (
        <SafeAreaProvider initialMetrics={METRICS}>
          <ThemeProvider><ConfirmProvider><Stack /></ConfirmProvider></ThemeProvider>
        </SafeAreaProvider>
      ),
      '(tabs)/_layout': () => <Tabs />,
      '(tabs)/index': () => <Text>Home</Text>,
      '(tabs)/activity': () => <Text>Activity</Text>,
      'accounts/index': () => <Text>Accounts list</Text>,
      'accounts/[id]': () => <Text>One account</Text>,
      form: Form,
    },
    { initialUrl }
  );
const go = (fn: () => void) => act(async () => fn());

describe('leaving a form', () => {
  it('goes straight back when nothing was entered', async () => {
    await open();
    await go(() => router.push('/form'));
    await go(() => router.back());
    expect(screen).toHavePathname('/');
  });

  it.each([
    ['back', () => router.back()],
    ['a replace', () => router.replace('/accounts')],
  ])('asks before %s throws away what was entered', async (_name, leave) => {
    await open();
    await go(() => router.push('/form'));
    await fireEvent.changeText(screen.getByTestId('name'), 'Hamza');
    await go(leave);
    expect(screen).toHavePathname('/form');
    await fireEvent.press(await screen.findByTestId('confirm-cancel'));
    expect(screen).toHavePathname('/form');

    await go(leave);
    await fireEvent.press(await screen.findByTestId('confirm-accept'));
    expect(screen).not.toHavePathname('/form');
  });

  it('does not ask after a save', async () => {
    await open();
    await go(() => router.push('/form'));
    await fireEvent.changeText(screen.getByTestId('name'), 'Hamza');
    await fireEvent.press(screen.getByTestId('save'));
    expect(screen).toHavePathname('/');
  });
});

it('deleting an account leaves the tabs underneath the list', async () => {
  await open();
  await go(() => router.push('/accounts/a1'));
  await go(() => { router.dismissAll(); router.push('/accounts'); });
  expect(screen).toHavePathname('/accounts');
  expect(router.canGoBack()).toBe(true);
  await go(() => router.back());
  expect(screen).toHavePathname('/');
});

it('"See all" on an account opens Activity in the tabs already there', async () => {
  await open();
  await go(() => router.push('/accounts/a1'));
  await go(() => router.dismissTo({ pathname: '/activity', params: { accountId: 'a1' } }));
  expect(screen).toHavePathnameWithParams('/activity?accountId=a1');
  // Not a second copy of the tabs stacked on the first.
  expect(router.canDismiss()).toBe(false);
});
