import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { getTranslator } from "@build-control/i18n/messages";
import {
  Progress,
  Pagination,
  KpiCard,
  TableRow,
  TableRowSummary,
  TableCell,
  Badge,
  Icon,
  type PaginationProps,
  ProjectCard,
  BrigadeCard,
  MaterialCard,
  MobileRecord,
  EmptyState,
  LoadingState,
  Button,
  IconButton,
  DataTable,
  type DataTableState,
} from "@build-control/ui";
import {
  icon_wallet,
  icon_arrow_up_down,
  icon_chevron_right,
  icon_arrow_down_left,
  icon_arrow_up_right,
  icon_building_2,
  icon_package,
  icon_circle_alert,
  icon_lock,
  icon_download,
  icon_search,
  icon_wifi_off,
} from "@build-control/ui/icons";
import "@build-control/design-tokens/tokens.css";
import "@build-control/design-tokens/typography.css";
import "@build-control/design-tokens/fonts.css";
import "@build-control/ui/foundation.css";
const translate = await getTranslator("ky", "dataDisplay");
const translateControls = await getTranslator("ky", "controls");
const exportLabel = await translateControls("ghost");
const labels: PaginationProps["labels"] = {
  navigation: await translate("pages"),
  previous: await translate("previous"),
  next: await translate("next"),
  pageSize: await translate("perPage"),
  empty: await translate("empty"),
  page: (page, count) => `${page} / ${count}`,
};
type Input = {
  family: string;
  state: string;
  density: "desktop" | "mobile";
  theme: "light" | "dark";
  t: string[];
  width: number;
  parentWidth: number;
  parentHeight: number;
  x: number;
  y: number;
  background: string;
  props: {
    value?: number;
    page?: number;
    trend?: "neutral" | "increase" | "decrease";
    selected?: boolean;
  };
};
// Reference fixture geometry: fixed column tracks (354/196/160/184/32 px).
// The second body row is highlighted with the selected surface token as reference selected data.
const readyDesktopStyles = `
          #slot [data-family="data-table"] table {
            table-layout: fixed;
          }
          #slot [data-family="data-table"] th {
            box-sizing: border-box;
          }
          #slot [data-family="data-table"] th:nth-child(1) {
            width: 354px;
          }
          #slot [data-family="data-table"] th:nth-child(2) {
            width: 196px;
          }
          #slot [data-family="data-table"] th:nth-child(3) {
            width: 160px;
          }
          #slot [data-family="data-table"] th:nth-child(4) {
            width: 184px;
          }
          #slot [data-family="data-table"] th:nth-child(5) {
            width: 32px;
          }
          #slot [data-family="data-table"] tbody tr:nth-child(2) td {
            background-color: var(--bc-surface-selected);
          }
        `;
function CalibrationTable({
  state,
  density,
  t,
}: Pick<Input, "state" | "density" | "t">) {
  const ready = state === "Works" || state === "Materials";
  const desktop = density === "desktop";
  const firstRow = desktop ? 6 : 1;
  const rows = ready
    ? Array.from({ length: 3 }, (_, index) => ({
        id: String(index),
        fields: t.slice(firstRow + index * 4, firstRow + (index + 1) * 4),
      }))
    : [];
  const status = (text: string | undefined) =>
    state === "Works" ? (
      <Badge variant={desktop ? "review" : "success"}>{text}</Badge>
    ) : (
      text
    );
  const chevron = (
    <span style={{ display: "flex", color: "var(--bc-text-secondary)" }}>
      <Icon icon={icon_chevron_right} decorative size={desktop ? 16 : 20} />
    </span>
  );
  const tableState: DataTableState = ready
    ? { kind: "ready" }
    : state === "Loading"
      ? {
          kind: "loading",
          content: (
            <LoadingState
              title={t[1] ?? ""}
              description={t[2] ?? ""}
              variant="embedded"
            />
          ),
        }
      : {
          kind: state === "Error" ? "error" : "empty",
          content: (
            <EmptyState
              title={t[1] ?? ""}
              description={t[2] ?? ""}
              variant={state === "Error" ? "error" : "no-data"}
              layout="embedded"
            />
          ),
        };
  return (
    <>
      <DataTable
        title={t[0] ?? ""}
        rows={rows}
        getRowId={(row) => row.id}
        density={density}
        state={tableState}
        actions={
          <IconButton
            icon={icon_download}
            label={exportLabel}
            size={desktop ? "m" : "l"}
          />
        }
        columns={[
          { id: "title", header: t[1], cell: (row) => row.fields[0] },
          {
            id: "location",
            header: t[2],
            cell: (row) => (
              <span style={{ color: "var(--bc-text-secondary)" }}>
                {row.fields[1]}
              </span>
            ),
          },
          {
            id: "quantity",
            header: t[3],
            cell: (row) => row.fields[2],
            variant: "number",
          },
          {
            id: "status",
            header: t[4],
            variant: state === "Materials" ? "caption" : "text",
            cell: (row) =>
              state === "Materials" ? (
                <span style={{ color: "var(--bc-feedback-success-text)" }}>
                  {row.fields[3]}
                </span>
              ) : (
                status(row.fields[3])
              ),
          },
          { id: "details", header: t[5], cell: () => chevron },
        ]}
        mobileRecord={(row) => (
          <MobileRecord
            title={row.fields[0]}
            description={row.fields[1]}
            value={row.fields[2]}
            status={status(row.fields[3])}
            {...(state === "Materials"
              ? { statusTone: "success" as const }
              : {})}
            actions={chevron}
          />
        )}
        pagination={
          ready && (
            <Pagination
              page={1}
              totalItems={120}
              pageSize={10}
              labels={labels}
              density={density}
              onPageChange={() => undefined}
            />
          )
        }
      />
      {desktop && ready && <style>{readyDesktopStyles}</style>}
    </>
  );
}

// The reference repeats the not-started caption for other work states.
// Resolve the standalone badge from its state, not the reference text.
const workBadgeStates = [
  {
    state: "Not started",
    variant: "neutral",
    label: await translate("notStarted"),
  },
  {
    state: "In progress",
    variant: "info",
    label: await translate("inProgress"),
  },
  { state: "In review", variant: "review", label: await translate("inReview") },
  { state: "Approved", variant: "success", label: await translate("approved") },
  { state: "Rejected", variant: "danger", label: await translate("rejected") },
] as const;

function Fixture({ family, state, density, t, props }: Input) {
  const { value = 0, page = 1, trend = "neutral", selected = false } = props;
  const material = state.startsWith("Material ");
  switch (family) {
    case "Data Table":
      return <CalibrationTable state={state} density={density} t={t} />;
    case "Work Badge": {
      const badge = workBadgeStates.find((entry) => entry.state === state);
      if (!badge) throw new Error(`Unmapped work badge state: ${state}`);
      return <Badge variant={badge.variant}>{badge.label}</Badge>;
    }
    case "Mobile Record":
      return (
        <MobileRecord
          title={t[0] ?? ""}
          description={t[1]}
          value={t[2]}
          status={
            state === "Work" ? <Badge variant="success">{t[3]}</Badge> : t[3]
          }
          {...(state === "Material" ? { statusTone: "success" as const } : {})}
          actions={
            <span
              style={{ display: "flex", color: "var(--bc-text-secondary)" }}
            >
              <Icon icon={icon_chevron_right} decorative size={20} />
            </span>
          }
        />
      );
    case "Project Card":
      return (
        <ProjectCard
          title={t[0] ?? ""}
          description={t[1]}
          icon={icon_building_2}
          status={
            <Badge
              variant={
                state === "Active"
                  ? "info"
                  : state === "Completed"
                    ? "success"
                    : "neutral"
              }
            >
              {t[2]}
            </Badge>
          }
          progress={
            <Progress
              label={t[3] ?? ""}
              density={density}
              value={state === "Active" ? 75 : state === "Completed" ? 100 : 0}
            />
          }
          owner={t[5]}
        />
      );
    case "Brigade Card":
      return (
        <BrigadeCard
          initials={t[0] ?? ""}
          title={t[1] ?? ""}
          description={t[2]}
          density={density}
          contact={t[3]}
          status={t[4]}
          tone={state === "Active" ? "success" : "neutral"}
        />
      );
    case "Material Card":
      return (
        <MaterialCard
          title={t[0] ?? ""}
          quantity={t[1]}
          status={t[2]}
          updated={t[3]}
          icon={icon_package}
          tone={
            state === "Available"
              ? "success"
              : state === "Low stock"
                ? "warning"
                : "error"
          }
        />
      );
    case "Loading":
      return (
        <LoadingState
          title={t[0] ?? ""}
          description={t[1] ?? ""}
          variant={state === "Page" ? "page" : "inline"}
        />
      );
    case "Empty State":
    case "Error State": {
      const icon =
        state === "Network"
          ? icon_wifi_off
          : state === "Server"
            ? icon_circle_alert
            : state === "Not found"
              ? icon_search
              : state === "Forbidden"
                ? icon_lock
                : null;
      return (
        <EmptyState
          title={t[0] ?? ""}
          description={t[1] ?? ""}
          variant={
            family === "Error State"
              ? "error"
              : state === "No results"
                ? "no-results"
                : "no-data"
          }
          {...(icon ? { icon } : {})}
          action={
            t[2] && (
              <Button
                size={density === "mobile" ? "l" : "m"}
                variant={state === "No results" ? "secondary" : "primary"}
              >
                {t[2]}
              </Button>
            )
          }
        />
      );
    }
    case "Table Cell": {
      const header = state === "Header";
      const cell = (
        <TableCell
          as={header ? "th" : "td"}
          variant={
            state === "Number"
              ? "number"
              : state === "Work status"
                ? "status"
                : "text"
          }
        >
          {state === "Work status" ? (
            <Badge variant="review">{t[0]}</Badge>
          ) : header ? (
            <span
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "var(--bc-space-4)",
              }}
            >
              {t[0]}
              <Icon icon={icon_arrow_up_down} decorative size={16} />
            </span>
          ) : (
            t[0]
          )}
        </TableCell>
      );
      return (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          {header ? (
            <thead>
              <tr>{cell}</tr>
            </thead>
          ) : (
            <tbody>
              <tr>{cell}</tr>
            </tbody>
          )}
        </table>
      );
    }
    case "Progress Bar":
      return <Progress label={t[0] ?? ""} value={value} density={density} />;
    case "Pagination":
      return (
        <Pagination
          page={page}
          pageSize={10}
          totalItems={120}
          labels={labels}
          density={density}
          onPageChange={() => undefined}
        />
      );
    case "KPI Card":
      return (
        <KpiCard
          title={t[0] ?? ""}
          value={t[1]}
          detail={t[2]}
          trend={trend}
          icon={icon_wallet}
          {...(trend === "neutral"
            ? {}
            : {
                detailIcon:
                  trend === "increase"
                    ? icon_arrow_up_right
                    : icon_arrow_down_left,
              })}
        />
      );
    case "Table Row": {
      const desktop = density === "desktop";
      // Column tracks are reference fixture geometry, not DataTable defaults.
      const tracks = desktop
        ? [348, 196, 160, 184, 32]
        : material
          ? [290, 68]
          : [224, 134];
      const status = material ? (
        <TableCell variant="caption" tone="success">
          {t[3]}
        </TableCell>
      ) : (
        <TableCell variant="status">
          <Badge variant="review">{t[3]}</Badge>
        </TableCell>
      );
      return (
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            tableLayout: "fixed",
          }}
        >
          <colgroup>
            {tracks.map((width, index) => (
              <col key={index} style={{ width }} />
            ))}
          </colgroup>
          <tbody>
            <TableRow density={density} selected={selected} layout="record">
              {desktop ? (
                <>
                  <TableCell>{t[0]}</TableCell>
                  <TableCell tone="secondary">{t[1]}</TableCell>
                  <TableCell variant="number">{t[2]}</TableCell>
                </>
              ) : (
                <TableCell>
                  <TableRowSummary
                    title={t[0]}
                    description={t[1]}
                    value={t[2]}
                  />
                </TableCell>
              )}
              {status}
              {desktop && (
                <TableCell tone="secondary">
                  <Icon icon={icon_chevron_right} decorative size={16} />
                </TableCell>
              )}
            </TableRow>
          </tbody>
        </table>
      );
    }
    default:
      throw new Error(`Unmapped ${family}`);
  }
}
const el = document.getElementById("root");
if (!el) throw new Error("root not found");
const root = createRoot(el);
export function mount(input: Input) {
  document.documentElement.dataset.theme = input.theme;
  flushSync(() =>
    root.render(
      <div
        style={{
          width: input.parentWidth,
          height: input.parentHeight,
          background: input.background,
          color: "var(--bc-text-primary)",
          position: "relative",
        }}
      >
        <div
          id="slot"
          style={{
            position: "absolute",
            left: input.x,
            top: input.y,
            width: input.family === "Work Badge" ? "max-content" : input.width,
            ...(input.family === "Work Badge" && {
              maxWidth: Math.min(
                input.parentWidth - input.x,
                window.innerWidth,
              ),
            }),
          }}
        >
          <Fixture {...input} />
        </div>
      </div>,
    ),
  );
}

export async function mountPaginationProbe(input: {
  language: "ru" | "ky";
  theme: Input["theme"];
  density: Input["density"];
  width: number;
  page: number;
  totalItems: number;
  withSelect: boolean;
}) {
  const t = await getTranslator(input.language, "dataDisplay");
  const probeLabels: PaginationProps["labels"] = {
    ...labels,
    navigation: await t("pages"),
    previous: await t("previous"),
    next: await t("next"),
    pageSize: await t("perPage"),
    empty: await t("empty"),
  };
  document.documentElement.lang = `${input.language}-KG`;
  document.documentElement.dataset.theme = input.theme;
  const calls = { page: [] as number[], size: [] as number[] };
  flushSync(() =>
    root.render(
      <div
        id="slot"
        style={{
          width: input.width,
          maxWidth: "100%",
          color: "var(--bc-text-primary)",
        }}
      >
        <Pagination
          density={input.density}
          page={input.page}
          pageSize={10}
          totalItems={input.totalItems}
          labels={probeLabels}
          onPageChange={(page) => calls.page.push(page)}
          {...(input.withSelect && {
            pageSizes: [10, 25],
            onPageSizeChange: (size) => calls.size.push(size),
          })}
        />
      </div>,
    ),
  );
  return { labels: probeLabels, calls };
}
