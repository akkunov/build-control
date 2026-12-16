import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getTranslator } from "@build-control/i18n/messages";
import {
  parseThemePreference,
  themePreferenceCookie,
} from "@build-control/ui/theme";
import { ApplicationShell } from "../../../../widgets/shell/shell";
import {
  isShellRole,
  visibleNavigation,
} from "../../../../widgets/shell/navigation";
import { LanguageControl } from "../../../language-control";
import { ThemeControl } from "../../../theme-control";
import { requestLanguage } from "../../../locale-request";

export default async function ShellPreview({
  params,
}: {
  params: Promise<{ role: string; section?: string[] }>;
}) {
  const { role, section = [] } = await params;
  const selectedRole = role.toUpperCase();
  if (!isShellRole(selectedRole) || role !== selectedRole.toLowerCase()) {
    notFound();
  }
  const language = await requestLanguage();
  const nav = await getTranslator(language, "navigation");
  const a11y = await getTranslator(language, "accessibility");
  const common = await getTranslator(language, "common");
  const design = await getTranslator(language, "design");

  // This isolated preview has no identity, business data or operations.
  const demoGrants = new Set([
    "home",
    "projects",
    "teams",
    "exceptions",
    "warehouses",
    "reports",
    "settings",
    "audit",
    "work",
    "acceptance",
    "defects",
    "materials",
    "tasks",
    "submissions",
    "tools",
    "results",
    "notifications",
    "profile",
    "catalog",
    "stock",
    "receipts",
    "requests",
    "issue",
    "transfers",
    "quarantine",
    "equipment",
    "inventory",
  ]);
  const menu = visibleNavigation(selectedRole, demoGrants);
  const selected = menu.find(
    (entry) => entry.href === "/" + [role, ...section].join("/"),
  );
  if (!selected) notFound();
  const entries = await Promise.all(
    menu.map(async (entry) => ({
      ...entry,
      href: "/shell-preview" + entry.href,
      label: await nav(entry.key),
    })),
  );
  const preference = parseThemePreference(
    (await cookies()).get(themePreferenceCookie)?.value,
  );

  return (
    <ApplicationShell
      entries={entries}
      active={selected.key}
      roleLabel={await nav(selectedRole)}
      labels={{
        brand: await a11y("shellBrand"),
        navigation: await a11y("shellNavigation"),
        more: await a11y("shellMore"),
        collapse: await a11y("shellCollapse"),
        expand: await a11y("shellExpand"),
        skip: await a11y("shellSkip"),
        search: await a11y("shellSearch"),
        noResults: await a11y("shellNoResults"),
        brandDescription: await a11y("shellBrandDescription"),
        workspace: await a11y("shellWorkspace"),
        collapseShort: await a11y("shellCollapseShort"),
        expandShort: await a11y("shellExpandShort"),
      }}
      preferences={
        <>
          <LanguageControl
            compact
            language={language}
            label={await common("language")}
            error={await common("languageError")}
          />
          <ThemeControl
            compact
            initial={preference}
            label={await design("theme")}
            options={{
              system: await design("system"),
              light: await design("light"),
              dark: await design("dark"),
            }}
          />
        </>
      }
    >
      <h1 className="bc-type-auth-heading-page">{await nav(selected.key)}</h1>
      <p className="bc-type-auth-caption">{await a11y("shellPreview")}</p>
      <p className="bc-type-auth-body-default">{await a11y("shellPending")}</p>
    </ApplicationShell>
  );
}
