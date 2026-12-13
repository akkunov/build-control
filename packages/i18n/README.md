# Локализация BUILD CONTROL

Пакет не зависит от React, Next.js, API, БД и дизайн-токенов. Next.js владеет доставкой языка в UI. Пакет владеет языковым контрактом, ICU-сообщениями и форматированием представления. [Архитектурный контракт](../../docs/specifications/DEV-01.2b.md).

```ts
import { getTranslator } from "@build-control/i18n/messages";
import { localeFormatters } from "@build-control/i18n/formatters";

const t = await getTranslator("ky", "common");
const label = await t("itemCount", { count: 2 });
const display = localeFormatters("ky");
const formattedAmount = display.currency("9007199254740993.17");
const formattedTime = display.time(new Date("2026-12-10T20:30:00Z"));
```

## Публичный API

| Импорт | Контракт |
|---|---|
| `@build-control/i18n/locale` | `Language`, `Locale`, `localeByLanguage`, `defaultLanguage`, `currency`, `businessTimeZone`, `isLanguage`, `resolveLanguage`, `languageCookie`, `LanguagePreferenceStore` |
| `@build-control/i18n/messages` | `Namespace`, `Key`, `getTranslator(language, namespace)`. Ключи выводятся из эталонного словаря, аргументы `greeting` и `itemCount` проверяются типами. |
| `@build-control/i18n/formatters` | `localeFormatters(language)`, методы `integer`, `decimal`, `percent`, `currency`, `date`, `time`, `dateTime`, `relativeTime`, `pluralCategory`. |
| `@build-control/i18n/backend` | `LocalizationDomain`, `LocalizablePayload`, `CodeTranslations`. Доменные модули определяют собственные объединения машинных кодов, слой представления отображает их на ключи. |

## Правила

- Выбор языка следует приоритету cookie → поддерживаемый `Accept-Language` по весу → `ru`. Значение cookie проверяется на сервере. Next Server Action сохраняет его на год и обновляет серверное дерево в той же навигации. В production cookie использует HTTPS. `LanguagePreferenceStore` задаёт точку интеграции для будущего профиля.
- Словарь выбранного языка загружается динамически по перечисленным импортам. При отсутствии ключа используется русский текст с русскими ICU-правилами. Если ключа нет в обоих словарях, возникает диагностическая ошибка. Сейчас тексты заполнены в `common`, остальные namespaces зарезервированы. Синхронно добавляйте ключи и параметры в RU/KY, включая тип аргументов для новых ICU-шаблонов.
- ICU возвращает обычный текст. Передавайте его в текстовый узел React, ARIA-атрибут или другой текстовый канал. Пользовательский контент передавайте как данные без автоматического перевода. HTML-канал должен определять собственное экранирование.
- `currency` принимает точную строку в основных единицах KGS или `bigint` для целых основных единиц. Поддерживается до 20 десятичных разрядов с отказом при превышении. Форматтер не является денежной моделью и не участвует в расчётах. `percent` принимает долю, например 0,25 для 25%. Методы даты и времени форматируют момент в Asia/Bishkek. Приложение выполняет форматирование на сервере с полными RU/KY данными Intl. В среде с неполными данными запрос форматтера явно завершится ошибкой вместо подстановки другой локали.
- API и домен передают стабильный код и аргументы. UI или будущий адаптер PDF, Excel, Telegram либо Email получает явный язык, выбирает словарь и передаёт результат в свой текстовый канал. Строительную и финансовую терминологию KY согласовывают отдельно.
- Правило JSX проверяет видимые литералы и доступные имена в JSX. Машинные атрибуты и идентификаторы исключены; названия языков хранятся как автнонимы в одном месте. Правило статическое и не отслеживает весь поток значений через переменные.

`pnpm test:i18n` проверяет пакет и литералы в JSX. Для браузерного прогона после `pnpm build` выполните `pnpm exec playwright install chromium` и `pnpm test:i18n:browser`. Для установленного Chrome можно задать `BC_BROWSER_CHANNEL=chrome`.
