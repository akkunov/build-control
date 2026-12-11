import type { Catalog } from "../catalog.ts";

export const catalog = {
  common: {
    title: "BUILD CONTROL — долбоордун негизи",
    description:
      "Веб-тиркеменин ишке киришин текшерүү үчүн техникалык баракча.",
    language: "Интерфейстин тили",
    languageError: "Тилди өзгөртүү мүмкүн болгон жок.",
    formatExample: "Форматтоо үлгүсү: {amount}, {dateTime}.",
    greeting: "Саламатсызбы, {name}!",
    itemCount: "{count, plural, one {# элемент} other {# элемент}}",
  },
  navigation: {},
  auth: {},
  director: {},
  accountant: {},
  validation: {},
  errors: {},
  statuses: {},
  notifications: {},
  reports: {},
  accessibility: {},
} satisfies Catalog;
