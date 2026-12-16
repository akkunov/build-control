import * as oidc from "openid-client";
import type { OidcSettings } from "./oidc-config.js";

export type LoginRequest = {
  state: string;
  nonce: string;
  challenge: string;
};

export type LoginChecks = {
  state: string;
  nonce: string;
  verifier: string;
};

export type VerifiedIdentity = { issuer: string; subject: string };

export type OidcProvider = {
  authorize(request: LoginRequest): URL;
  exchange(callback: URL, checks: LoginChecks): Promise<VerifiedIdentity>;
  logout(): URL;
};

function sameOriginEndpoint(value: string | undefined, issuer: URL) {
  if (!value) throw new Error("OIDC endpoint missing");
  const url = new URL(value);
  if (
    url.origin !== issuer.origin ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  ) {
    throw new Error("Untrusted OIDC endpoint");
  }
}

export async function createOidcProvider(
  settings: OidcSettings,
): Promise<OidcProvider> {
  const issuer = new URL(settings.issuer);
  const config = await oidc.discovery(
    issuer,
    settings.clientId,
    {
      client_secret: settings.clientSecret,
      token_endpoint_auth_method: "client_secret_basic",
      id_token_signed_response_alg: "RS256",
    },
    oidc.ClientSecretBasic(settings.clientSecret),
    { execute: [oidc.enableNonRepudiationChecks] },
  );

  const metadata = config.serverMetadata();
  if (
    metadata.issuer !== settings.issuer ||
    !metadata.code_challenge_methods_supported?.includes("S256")
  ) {
    throw new Error("OIDC provider metadata rejected");
  }
  sameOriginEndpoint(metadata.authorization_endpoint, issuer);
  sameOriginEndpoint(metadata.token_endpoint, issuer);
  sameOriginEndpoint(metadata.jwks_uri, issuer);
  sameOriginEndpoint(metadata.end_session_endpoint, issuer);

  return {
    authorize(request) {
      return oidc.buildAuthorizationUrl(config, {
        redirect_uri: settings.callbackUrl,
        scope: "openid",
        response_type: "code",
        code_challenge_method: "S256",
        code_challenge: request.challenge,
        state: request.state,
        nonce: request.nonce,
      });
    },

    async exchange(callback, checks) {
      const tokens = await oidc.authorizationCodeGrant(config, callback, {
        expectedState: checks.state,
        expectedNonce: checks.nonce,
        pkceCodeVerifier: checks.verifier,
        idTokenExpected: true,
      });
      const claims = tokens.claims();
      if (!claims || claims.iss !== settings.issuer || !claims.sub) {
        throw new Error("OIDC identity rejected");
      }
      const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      if (
        audience.length !== 1 ||
        audience[0] !== settings.clientId ||
        (claims.azp !== undefined && claims.azp !== settings.clientId)
      ) {
        throw new Error("OIDC audience rejected");
      }
      // Provider tokens are discarded and never sent to the browser or DB.
      return { issuer: claims.iss, subject: claims.sub };
    },

    logout() {
      return oidc.buildEndSessionUrl(config, {
        client_id: settings.clientId,
        post_logout_redirect_uri: settings.logoutUrl,
      });
    },
  };
}
