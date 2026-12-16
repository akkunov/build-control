export type OidcSettings = Readonly<{
  issuer: string;
  clientId: string;
  clientSecret: string;
  callbackUrl: string;
  logoutUrl: string;
}>;

function secureUrl(value: string | undefined, name: string) {
  let url: URL;
  try {
    url = new URL(value ?? "");
  } catch {
    throw new Error(`Invalid OIDC setting: ${name}`);
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(`Invalid OIDC setting: ${name}`);
  }
  return url;
}

export function readOidcSettings(input: NodeJS.ProcessEnv): OidcSettings {
  const issuer = secureUrl(input.OIDC_ISSUER, "OIDC_ISSUER");
  const callback = secureUrl(input.OIDC_CALLBACK_URL, "OIDC_CALLBACK_URL");
  const logout = secureUrl(input.OIDC_LOGOUT_URL, "OIDC_LOGOUT_URL");
  if (!/\/realms\/[A-Za-z0-9_-]+$/.test(issuer.pathname)) {
    throw new Error("Invalid OIDC setting: OIDC_ISSUER");
  }
  if (callback.pathname !== "/api/v1/auth/callback") {
    throw new Error("Invalid OIDC setting: OIDC_CALLBACK_URL");
  }
  if (logout.origin !== callback.origin || logout.pathname !== "/login") {
    throw new Error("Invalid OIDC setting: OIDC_LOGOUT_URL");
  }
  const clientId = input.OIDC_CLIENT_ID;
  const clientSecret = input.OIDC_CLIENT_SECRET;
  if (!clientId || !/^[A-Za-z0-9._-]{1,128}$/.test(clientId)) {
    throw new Error("Invalid OIDC setting: OIDC_CLIENT_ID");
  }
  if (!clientSecret || clientSecret.trim().length < 32) {
    throw new Error("Invalid OIDC setting: OIDC_CLIENT_SECRET");
  }
  return {
    issuer: issuer.href,
    clientId,
    clientSecret,
    callbackUrl: callback.href,
    logoutUrl: logout.href,
  };
}
