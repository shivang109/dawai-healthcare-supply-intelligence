import { auth } from '../firebase/firebase';

/**
 * Performs an authenticated fetch against the DAWAI backend by attaching the
 * current Firebase user's ID token in the Authorization header when signed in.
 */
export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }

  const currentUser = auth.currentUser;
  if (currentUser) {
    try {
      const idToken = await currentUser.getIdToken();
      if (idToken) {
        headers.set('Authorization', `Bearer ${idToken}`);
      }
    } catch {
      // Proceed without token if refresh transiently fails; server will return 401 if required
    }
  }

  return fetch(input, {
    ...init,
    headers,
  });
}
