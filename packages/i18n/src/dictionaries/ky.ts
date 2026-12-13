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
  design: {
    theme: "Жасалгалоо темасы",
    system: "Системалык",
    light: "Жарык",
    dark: "Караңгы",
    palette: "Түстөр топтому",
    semantic: "Маанилик түстөр",
    controls: "Башкаруу элементтеринин түстөрү",
    typography: "Типография",
    spacing: "Аралыктар",
    radius: "Бурчтарды тегеректөө",
    layout: "Жайгашуу өлчөмдөрү",
    icons: "Сөлөкөттөр",
    samples: "RU/KY типографиясынын үлгүлөрү",
    styleSample: "Текст үлгүсү: Ө ө Ү ү Ң ң · 0123456789",
    sample:
      "Кыргызча жана орусча текст: Ө ө Ү ү Ң ң. Узун сап экрандын туурасына жараша ташылат. 0123456789.",
    viewport: "Экрандын туурасы",
    iconExample: "Солго жебе",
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
