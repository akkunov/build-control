import { useEffect, useId, useRef, useState } from "react";
import { localeFormatters } from "@build-control/i18n/formatters";
import { localeByLanguage } from "@build-control/i18n/locale";
import { getTranslator } from "@build-control/i18n/messages";
import { Badge, Button, Input, Select, type Density } from "@build-control/ui";
import { Field, bodyType } from "../../../packages/ui/src/controls/field";
import {
  icon_copy,
  icon_download,
} from "../../../packages/ui/src/control-icons.generated";
import {
  icon_pencil,
  icon_trash_2,
} from "../../../packages/ui/src/icons.generated";
import { BottomSheet, Drawer, Popover } from "@build-control/ui/overlay";
import { OverlayActionList } from "../../../packages/ui/src/overlay/overlay-action-list";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";
import styles from "./advanced-overlay-fixture.module.css";

async function labels(language: "ru" | "ky") {
  const t = await getTranslator(language, "overlay");
  const data = await getTranslator(language, "dataDisplay");
  return {
    title: await t("advancedWorkTitle"),
    location: await t("advancedLocation"),
    close: await t("close"),
    cancel: await t("cancel"),
    save: await t("save"),
    loading: await t("loading"),
    workType: await t("workType"),
    work: await t("workExample"),
    volume: await t("decisionWorkVolume"),
    responsible: await t("responsibleExample"),
    notStarted: await data("notStarted"),
    comment: await t("advancedComment"),
    placeholder: await t("reasonPlaceholder"),
    fetching: await t("advancedFetching"),
    error: await t("advancedFetchError"),
    retry: await t("retry"),
    retryDescription: await t("alertErrorDescription"),
    actions: await t("advancedActions"),
    edit: await t("advancedEdit"),
    download: await t("advancedDownload"),
    copy: await t("advancedCopy"),
    remove: await t("remove"),
    acknowledge: await t("acknowledge"),
    brigade: await t("advancedBrigade"),
    newWork: await t("advancedNewWork"),
    quantity: await t("advancedQuantity"),
    date: await t("advancedDate"),
    info: await t("infoTitle"),
    infoText: await t("advancedInfo"),
    filter: await t("advancedFilter"),
    choose: await t("advancedChoose"),
    apply: await t("advancedApply"),
  };
}

const translations = { ru: await labels("ru"), ky: await labels("ky") };
const variants = [
  "drawer-details",
  "drawer-edit",
  "drawer-loading",
  "drawer-error",
  "sheet-actions",
  "sheet-details",
  "sheet-form",
  "popover-info",
  "popover-actions",
  "popover-filter",
] as const;
type Variant = (typeof variants)[number];

export default function AdvancedOverlayFixture({
  language,
  density,
  nestedMode = false,
}: {
  language: "ru" | "ky";
  density: Density;
  nestedMode?: boolean;
}) {
  const text = translations[language];
  const [variant, setVariant] = useState<Variant>("drawer-details");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [comment, setComment] = useState("");
  const [count, setCount] = useState(0);
  const [ready, setReady] = useState(false);
  const [nested, setNested] = useState(false);
  const [removed, setRemoved] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const nestedAnchor = useRef<HTMLButtonElement>(null);
  const popoverId = useId();
  const nestedId = useId();
  const commentId = useId();
  const dateId = useId();
  const initialDate = "2026-11-30";
  const [date, setDate] = useState<Date | null>(() => new Date(initialDate));

  useEffect(() => {
    const fail = () => setVariant("drawer-error");
    const complete = () => setOpen(false);
    const removeAnchor = () => setRemoved(true);
    document.addEventListener("fixture-fail", fail);
    document.addEventListener("fixture-complete", complete);
    document.addEventListener("fixture-remove-anchor", removeAnchor);
    setReady(true);
    return () => {
      document.removeEventListener("fixture-fail", fail);
      document.removeEventListener("fixture-complete", complete);
      document.removeEventListener("fixture-remove-anchor", removeAnchor);
    };
  }, []);

  const act = () => {
    setCount((n) => n + 1);
    if (variant === "drawer-edit" || variant === "drawer-error")
      setVariant("drawer-loading");
    else if (variant === "sheet-form") setPending(true);
    else setOpen(false);
  };
  const common = {
    open,
    density,
    onOpenChange: (next: false) => setOpen(next),
  };
  const modal = { ...common, closeLabel: text.close };
  const drawer = {
    ...modal,
    title: text.title,
    description: text.location,
    cancelLabel: text.cancel,
    actionLabel:
      variant === "drawer-loading"
        ? text.loading
        : variant === "drawer-error"
          ? text.retry
          : text.save,
    onAction: act,
  };
  const options = [{ value: "reinforcement", label: text.work }];
  const nestedPanel = nestedMode ? (
    <Popover
      id={nestedId}
      open={nested}
      anchor={() => nestedAnchor.current}
      title={text.info}
      state="info"
      density={density}
      onOpenChange={(next) => setNested(next)}
    >
      <p className={bodyType[density]}>{text.infoText}</p>
    </Popover>
  ) : undefined;
  const details = (
    <>
      <div>
        <Badge variant="neutral">{text.notStarted}</Badge>
      </div>
      <p className="bc-type-auth-body-emphasis">{text.work}</p>
      <p className="bc-type-auth-number-balance">{text.volume}</p>
      <p className={[bodyType[density], styles.secondary].join(" ")}>
        {text.responsible}
      </p>
      {nestedMode && (
        <Button
          ref={nestedAnchor}
          data-testid="nested-trigger"
          aria-haspopup="dialog"
          aria-expanded={nested}
          aria-controls={nestedId}
          onClick={() => setNested(true)}
        >
          {text.info}
        </Button>
      )}
    </>
  );
  const sheetActions = [
    { id: "edit", label: text.edit, icon: icon_pencil, onSelect: act },
    {
      id: "download",
      label: text.download,
      icon: icon_download,
      onSelect: act,
    },
    {
      id: "remove",
      label: text.remove,
      icon: icon_trash_2,
      destructive: true,
      onSelect: act,
    },
  ];
  const popActions = [
    { id: "copy", label: text.copy, icon: icon_copy, onSelect: act },
    {
      id: "download",
      label: text.download,
      icon: icon_download,
      onSelect: act,
    },
  ];
  const titles: Record<Variant, string> = {
    "drawer-details": text.title,
    "drawer-edit": text.edit,
    "drawer-loading": text.loading,
    "drawer-error": text.error,
    "sheet-actions": text.actions,
    "sheet-details": text.title,
    "sheet-form": text.newWork,
    "popover-info": text.info,
    "popover-actions": text.actions,
    "popover-filter": text.filter,
  };

  function content() {
    switch (variant) {
      case "drawer-details":
        return (
          <Drawer {...drawer} state="details" hostContent={nestedPanel}>
            {details}
          </Drawer>
        );
      case "drawer-edit":
        return (
          <Drawer {...drawer} state="edit">
            <Select
              density={density}
              label={text.workType}
              options={options}
              defaultValue="reinforcement"
            />
            <Field
              id={commentId}
              density={density}
              label={text.comment}
              helperText={comment.length + " / 500"}
            >
              <textarea
                id={commentId}
                className={[bodyType[density], styles.comment].join(" ")}
                aria-describedby={commentId + "-help"}
                placeholder={text.placeholder}
                maxLength={500}
                value={comment}
                onChange={(event) => setComment(event.target.value)}
              />
            </Field>
          </Drawer>
        );
      case "drawer-loading":
        return (
          <Drawer
            {...drawer}
            state="loading"
            message={{ title: text.loading, description: text.fetching }}
          />
        );
      case "drawer-error":
        return (
          <Drawer
            {...drawer}
            state="error"
            message={{ title: text.error, description: text.retryDescription }}
          />
        );
      case "sheet-actions":
        return (
          <BottomSheet {...modal} state="actions" title={text.actions}>
            <OverlayActionList items={sheetActions} density={density} />
          </BottomSheet>
        );
      case "sheet-details":
        return (
          <BottomSheet
            {...modal}
            state="details"
            title={text.title}
            actionLabel={text.acknowledge}
            onAction={act}
          >
            <div>
              <Badge variant="neutral">{text.notStarted}</Badge>
            </div>
            <p className="bc-type-auth-number-balance">{text.volume}</p>
            <p className={[bodyType[density], styles.secondary].join(" ")}>
              {text.brigade}
            </p>
          </BottomSheet>
        );
      case "sheet-form":
        return (
          <BottomSheet
            {...modal}
            state="form"
            title={text.newWork}
            actionLabel={pending ? text.loading : text.save}
            cancelLabel={text.cancel}
            pending={pending}
            onAction={act}
          >
            <Input
              density={density}
              label={text.quantity}
              type="number"
              min={0}
              defaultValue="100"
              required
            />
            <Field id={dateId} density={density} label={text.date}>
              <input
                id={dateId}
                type="date"
                defaultValue={initialDate}
                lang={localeByLanguage[language]}
                aria-description={
                  date ? localeFormatters(language).date(date) : undefined
                }
                onChange={(event) => setDate(event.currentTarget.valueAsDate)}
                className={[bodyType[density], styles.date].join(" ")}
                data-density={density}
              />
            </Field>
          </BottomSheet>
        );
      case "popover-info":
      case "popover-actions":
      case "popover-filter":
        return (
          <Popover
            {...common}
            key={variant}
            id={popoverId}
            anchor={() => anchor.current}
            title={titles[variant]}
            state={
              variant === "popover-info"
                ? "info"
                : variant === "popover-actions"
                  ? "actions"
                  : "filter"
            }
          >
            {variant === "popover-info" ? (
              <p className={[bodyType[density], styles.secondary].join(" ")}>
                {text.infoText}
              </p>
            ) : variant === "popover-actions" ? (
              <OverlayActionList items={popActions} density={density} />
            ) : (
              <form
                className={styles.filter}
                onSubmit={(event) => {
                  event.preventDefault();
                  act();
                }}
              >
                <Select
                  density={density}
                  label={text.workType}
                  options={options}
                  placeholder={text.choose}
                  defaultValue=""
                  required
                />
                <Button size={density === "mobile" ? "l" : "m"} type="submit">
                  {text.apply}
                </Button>
              </form>
            )}
          </Popover>
        );
    }
  }

  return (
    <main className={styles.fixture}>
      <h1>{text.title}</h1>
      <div className={styles.triggers}>
        {variants.map((item) =>
          removed && item === "popover-info" ? null : (
            <button
              key={item}
              type="button"
              data-testid={"open-" + item}
              aria-haspopup={item.startsWith("popover") ? "dialog" : undefined}
              aria-expanded={
                item.startsWith("popover")
                  ? open && item === variant
                  : undefined
              }
              aria-controls={
                item.startsWith("popover") && open && item === variant
                  ? popoverId
                  : undefined
              }
              onClick={(event) => {
                if (open && item === variant && item.startsWith("popover")) {
                  setOpen(false);
                  return;
                }
                anchor.current = event.currentTarget;
                setVariant(item);
                setPending(false);
                setComment("");
                setDate(new Date(initialDate));
                setNested(false);
                setOpen(true);
              }}
            >
              {titles[item]}
            </button>
          ),
        )}
      </div>
      <span hidden data-testid="fixture-ready">
        {String(ready)}
      </span>
      <span hidden data-testid="actions">
        {count}
      </span>
      {content()}
    </main>
  );
}
