// The domain owns each concrete code union. Localization only maps codes to messages.
export type LocalizationDomain =
  | "apiError"
  | "validation"
  | "paymentStatus"
  | "projectStatus"
  | "approvalStatus"
  | "systemNotification";

export type LocalizablePayload<
  Domain extends LocalizationDomain,
  Code extends string,
  Parameters extends Readonly<
    Record<string, string | number | boolean | null>
  > = Record<string, never>,
> = Readonly<{ domain: Domain; code: Code; parameters?: Parameters }>;

export type CodeTranslations<
  Code extends string,
  MessageKey extends string,
> = Readonly<Record<Code, MessageKey>>;
