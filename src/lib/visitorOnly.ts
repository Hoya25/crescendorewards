// "Get ready for launch" on the status page (/how-it-works, /membership) is for
// signed-out visitors only. It stays hidden until the sign-in state is known,
// so a signed-in member never sees it flash.
export function launchButtonVisible(state: { signedIn: boolean; loading: boolean }): boolean {
  return !state.loading && !state.signedIn;
}
