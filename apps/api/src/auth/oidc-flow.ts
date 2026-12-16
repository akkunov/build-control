import type { OidcSettings } from "./oidc-config.js";
import type { OidcProvider } from "./oidc-client.js";
import type { createSessionStore } from "./session-store.js";

type Store = Pick<
  ReturnType<typeof createSessionStore>,
  "beginLogin" | "consumeLogin" | "issueForVerifiedIdentity" | "revoke"
>;

export function createOidcFlow(
  settings: OidcSettings,
  provider: OidcProvider,
  store: Store,
) {
  return {
    async begin() {
      const attempt = await store.beginLogin();
      return {
        binding: attempt.binding,
        redirect: provider.authorize(attempt),
      };
    },

    async complete(callback: URL, binding: string) {
      const expected = new URL(settings.callbackUrl);
      if (
        callback.origin !== expected.origin ||
        callback.pathname !== expected.pathname ||
        callback.hash ||
        callback.username ||
        callback.password
      ) {
        return null;
      }
      const states = callback.searchParams.getAll("state");
      const codes = callback.searchParams.getAll("code");
      const state = states[0];
      const code = codes[0];
      if (
        states.length !== 1 ||
        codes.length !== 1 ||
        !state ||
        !code ||
        callback.searchParams.has("error")
      ) {
        return null;
      }
      const attempt = await store.consumeLogin(state, binding);
      if (!attempt) return null;
      const identity = await provider.exchange(callback, {
        state,
        nonce: attempt.nonce,
        verifier: attempt.verifier,
      });
      if (identity.issuer !== settings.issuer) return null;
      return store.issueForVerifiedIdentity(identity.issuer, identity.subject);
    },

    async logout(token: string) {
      // Local session revocation is mandatory even if IdP redirect fails.
      await store.revoke(token);
      return provider.logout();
    },
  };
}
