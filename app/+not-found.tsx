import { Redirect } from 'expo-router';

/** A link to a page that does not exist opens the app where it normally starts. */
export default function NotFound() {
  return <Redirect href="/" />;
}
