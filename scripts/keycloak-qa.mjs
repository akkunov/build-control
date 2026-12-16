import { randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile, chmod } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { freeLoopbackPort, run, runPnpm } from "./process.mjs";

const secret = () => randomBytes(32).toString("base64url");
const dir = await mkdtemp(join(tmpdir(), "bc-keycloak-"));
const name = "bc-keycloak-" + randomBytes(8).toString("hex");
const key = join(dir, "key.pem");
const cert = join(dir, "cert.pem");
const realmFile = join(dir, "build-control-realm.json");
const port = await freeLoopbackPort();
const origin = `https://127.0.0.1:${port}`;
const callback = "https://127.0.0.1:3443/api/v1/auth/callback";
const logout = "https://127.0.0.1:3443/login";
const env = {
  ...process.env,
  BC_QA_CLIENT_SECRET: secret(),
  BC_QA_USER_PASSWORD: secret(),
};
let created = false;
try {
  await run(process.env.BC_QA_OPENSSL || "openssl", [
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "1",
    "-subj",
    "/CN=127.0.0.1",
    "-addext",
    "subjectAltName=IP:127.0.0.1",
    "-keyout",
    key,
    "-out",
    cert,
  ]);
  // The directory is private; the dev-only mounted key must be readable by
  // the unprivileged container UID. It is removed on exit.
  await chmod(key, 0o644);
  await chmod(cert, 0o644);
  await writeFile(
    realmFile,
    JSON.stringify({
      realm: "build-control",
      enabled: true,
      sslRequired: "all",
      registrationAllowed: false,
      resetPasswordAllowed: false,
      verifyEmail: false,
      clients: [
        {
          clientId: "build-control",
          enabled: true,
          protocol: "openid-connect",
          publicClient: false,
          clientAuthenticatorType: "client-secret",
          secret: "${BC_QA_CLIENT_SECRET}",
          standardFlowEnabled: true,
          implicitFlowEnabled: false,
          directAccessGrantsEnabled: false,
          serviceAccountsEnabled: false,
          redirectUris: [callback],
          attributes: {
            "pkce.code.challenge.method": "S256",
            "id.token.signed.response.alg": "RS256",
            "post.logout.redirect.uris": logout,
          },
        },
      ],
      users: [
        {
          username: "qa-user",
          enabled: true,
          emailVerified: true,
          email: "qa@example.invalid",
          firstName: "QA",
          lastName: "Fixture",
          credentials: [
            {
              type: "password",
              value: "${BC_QA_USER_PASSWORD}",
              temporary: false,
            },
          ],
        },
      ],
    }),
  );
  await run(
    "docker",
    [
      "create",
      "--name",
      name,
      "-p",
      `127.0.0.1:${port}:8443`,
      "-e",
      "BC_QA_CLIENT_SECRET",
      "-e",
      "BC_QA_USER_PASSWORD",
      "--mount",
      `type=bind,source=${key},target=/tmp/bc-key.pem,readonly`,
      "--mount",
      `type=bind,source=${cert},target=/tmp/bc-cert.pem,readonly`,
      "--mount",
      `type=bind,source=${realmFile},target=/opt/keycloak/data/import/build-control-realm.json,readonly`,
      "quay.io/keycloak/keycloak:26.8.3",
      "start-dev",
      "--import-realm",
      "--http-enabled=false",
      `--hostname=${origin}`,
      "--https-certificate-file=/tmp/bc-cert.pem",
      "--https-certificate-key-file=/tmp/bc-key.pem",
    ],
    { env },
  );
  created = true;
  await run("docker", ["start", name]);
  await runPnpm(["--filter", "@build-control/api", "test:keycloak"], {
    env: {
      ...env,
      NODE_EXTRA_CA_CERTS: cert,
      NODE_TLS_REJECT_UNAUTHORIZED: "1",
      OIDC_ISSUER: `${origin}/realms/build-control`,
      OIDC_CLIENT_ID: "build-control",
      OIDC_CLIENT_SECRET: env.BC_QA_CLIENT_SECRET,
      OIDC_CALLBACK_URL: callback,
      OIDC_LOGOUT_URL: logout,
    },
  });
} finally {
  try {
    if (created) await run("docker", ["rm", "-f", name]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
