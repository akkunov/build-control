import { useState, useSyncExternalStore } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { isLanguage, type Language } from "@build-control/i18n/locale";
import { getTranslator, type Key } from "@build-control/i18n/messages";
import {
  Badge,
  BrigadeCard,
  Button,
  Card,
  CardActions,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  InlineFilters,
  Icon,
  KpiCard,
  LoadingState,
  MaterialCard,
  MobileRecord,
  Pagination,
  Progress,
  ProjectCard,
  TableCell,
  TableRow,
  TableRowSummary,
  type BadgeVariant,
  type DataColumn,
  type DataSort,
  type DataTableState,
  type Density,
  type PaginationProps,
} from "@build-control/ui";
import {
  icon_arrow_down_left,
  icon_arrow_up_right,
  icon_building_2,
  icon_chart_column,
  icon_chevron_right,
  icon_circle_alert,
  icon_lock,
  icon_package,
  icon_search,
  icon_wifi_off,
} from "@build-control/ui/icons";
import styles from "./data-display-story.module.css";

async function strings(language: Language) {
  const translate = await getTranslator(language, "dataDisplay");
  return {
    title: await translate("title"),
    table: await translate("table"),
    materials: await translate("materials"),
    cards: await translate("cards"),
    metrics: await translate("metrics"),
    month: await translate("month"),
    project: await translate("project"),
    projectDetail: await translate("projectDetail"),
    owner: await translate("owner"),
    brigade: await translate("brigade"),
    brigadeDetail: await translate("brigadeDetail"),
    contact: await translate("contact"),
    material: await translate("material"),
    updated: await translate("updated"),
    active: await translate("active"),
    inactive: await translate("inactive"),
    available: await translate("available"),
    low: await translate("low"),
    out: await translate("out"),
    quantity: await translate("quantity"),
    bags: await translate("bags"),
    done: await translate("done"),
    badges: await translate("badges"),
    notStarted: await translate("notStarted"),
    inProgress: await translate("inProgress"),
    inReview: await translate("inReview"),
    approved: await translate("approved"),
    rejected: await translate("rejected"),
    progress: await translate("progress"),
    cells: await translate("cells"),
    records: await translate("records"),
    pages: await translate("pages"),
    previous: await translate("previous"),
    next: await translate("next"),
    perPage: await translate("perPage"),
    search: await translate("search"),
    filters: await translate("filters"),
    apply: await translate("apply"),
    reset: await translate("reset"),
    all: await translate("all"),
    status: await translate("status"),
    name: await translate("name"),
    location: await translate("location"),
    selection: await translate("selection"),
    select: await translate("select"),
    sort: await translate("sort"),
    ascending: await translate("ascending"),
    descending: await translate("descending"),
    scroll: await translate("scroll"),
    feedback: await translate("feedback"),
    empty: await translate("empty"),
    emptyDetail: await translate("emptyDetail"),
    noResults: await translate("noResults"),
    noResultsDetail: await translate("noResultsDetail"),
    loading: await translate("loading"),
    loadingDetail: await translate("loadingDetail"),
    error: await translate("error"),
    network: await translate("network"),
    missing: await translate("missing"),
    denied: await translate("denied"),
    retry: await translate("retry"),
    ready: await translate("ready"),
    desktop: await translate("desktop"),
    mobile: await translate("mobile"),
    long: await translate("long"),
    longName: await translate("longName"),
    workTwo: await translate("workTwo"),
    workThree: await translate("workThree"),
    workFour: await translate("workFour"),
    workFive: await translate("workFive"),
    workSix: await translate("workSix"),
    blockOne: await translate("blockOne"),
    blockTwo: await translate("blockTwo"),
    deltaUp: await translate("deltaUp"),
    deltaDown: await translate("deltaDown"),
    planned: await translate("planned"),
    complete: await translate("complete"),
    disabled: await translate("disabled"),
  } satisfies Record<Key<"dataDisplay">, string>;
}
type Text = Awaited<ReturnType<typeof strings>>;
const localized = { ru: await strings("ru"), ky: await strings("ky") };

const meta = { title: "Build Control/Data Display" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const mobileQuery = "(max-width: 47.999rem)";
function subscribe(change: () => void) {
  const query = window.matchMedia(mobileQuery);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
function useDensity(): Density {
  const mobile = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(mobileQuery).matches,
    () => false,
  );
  return mobile ? "mobile" : "desktop";
}

const statuses = [
  "notStarted",
  "inProgress",
  "inReview",
  "approved",
  "rejected",
] as const;
type WorkStatus = (typeof statuses)[number];
const variantByStatus = {
  notStarted: "neutral",
  inProgress: "info",
  inReview: "review",
  approved: "success",
  rejected: "danger",
} satisfies Record<WorkStatus, BadgeVariant>;

type Work = {
  id: string;
  name: string;
  location: string;
  quantity: string;
  status: WorkStatus;
};
function records(text: Text): readonly Work[] {
  return [
    {
      id: "work-01",
      name: text.longName,
      location: text.blockOne,
      quantity: "120",
      status: "inProgress",
    },
    {
      id: "work-02",
      name: text.workTwo,
      location: text.blockTwo,
      quantity: "24",
      status: "inReview",
    },
    {
      id: "work-03",
      name: text.workThree,
      location: text.blockOne,
      quantity: "7",
      status: "approved",
    },
    {
      id: "work-04",
      name: text.workFour,
      location: text.blockOne,
      quantity: "52",
      status: "notStarted",
    },
    {
      id: "work-05",
      name: text.workFive,
      location: text.blockTwo,
      quantity: "19",
      status: "rejected",
    },
    {
      id: "work-06",
      name: text.workSix,
      location: text.blockTwo,
      quantity: "0",
      status: "notStarted",
    },
  ];
}

function WorkBadge({ status, text }: { status: WorkStatus; text: Text }) {
  return <Badge variant={variantByStatus[status]}>{text[status]}</Badge>;
}

const getRowId = (row: Work) => row.id;
function columns(
  text: Text,
): readonly [DataColumn<Work>, ...DataColumn<Work>[]] {
  return [
    {
      id: "name",
      header: text.name,
      cell: (row) => row.name,
      sortLabel: text.name,
    },
    { id: "location", header: text.location, cell: (row) => row.location },
    {
      id: "quantity",
      header: text.quantity,
      variant: "number",
      cell: (row) => row.quantity,
      sortLabel: text.quantity,
    },
    {
      id: "status",
      header: text.status,
      variant: "status",
      cell: (row) => <WorkBadge status={row.status} text={text} />,
    },
  ];
}
function record(row: Work, text: Text, selected: boolean) {
  return (
    <MobileRecord
      title={row.name}
      description={row.location}
      selected={selected}
      details={[{ id: "quantity", label: text.quantity, value: row.quantity }]}
      status={<WorkBadge status={row.status} text={text} />}
    />
  );
}

function paginationLabels(text: Text): PaginationProps["labels"] {
  return {
    navigation: text.pages,
    previous: text.previous,
    next: text.next,
    pageSize: text.perPage,
    empty: text.empty,
    page: (page, count) => `${page} / ${count}`,
  };
}

function InteractiveTable({ text }: { text: Text }) {
  const density = useDensity();
  const [draft, setDraft] = useState({ query: "", status: "" });
  const [applied, setApplied] = useState(draft);
  const [sort, setSort] = useState<DataSort | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(2);
  const query = applied.query.trim().toLowerCase();
  const matches = records(text).filter(
    (row) =>
      row.name.toLowerCase().includes(query) &&
      (!applied.status || row.status === applied.status),
  );
  if (sort) {
    const direction = sort.direction === "ascending" ? 1 : -1;
    matches.sort((left, right) => {
      if (sort.columnId === "quantity") {
        const a = BigInt(left.quantity);
        const b = BigInt(right.quantity);
        return (a === b ? 0 : a < b ? -1 : 1) * direction;
      }
      return (
        (left.name === right.name ? 0 : left.name < right.name ? -1 : 1) *
        direction
      );
    });
  }
  function reset() {
    const next = { query: "", status: "" };
    setDraft(next);
    setApplied(next);
    setPage(1);
  }
  const empty: DataTableState = {
    kind: "empty",
    content: (
      <EmptyState
        title={text.noResults}
        description={text.noResultsDetail}
        variant="no-results"
        layout="embedded"
        action={
          <Button
            variant="secondary"
            size={density === "mobile" ? "l" : "m"}
            onClick={reset}
          >
            {text.reset}
          </Button>
        }
      />
    ),
  };
  return (
    <DataTable
      title={text.table}
      rows={matches.slice((page - 1) * pageSize, page * pageSize)}
      columns={columns(text)}
      getRowId={getRowId}
      density={density}
      state={matches.length ? { kind: "ready" } : empty}
      scrollLabel={text.scroll}
      mobileRecord={(row, { selected }) => record(row, text, selected)}
      sorting={{
        value: sort,
        mobileLabel: text.sort,
        directionLabel: (direction) => text[direction],
        onChange: (value) => {
          setSort(value);
          setPage(1);
        },
      }}
      selection={{
        columnLabel: text.selection,
        controlLabel: text.select,
        selectedIds: selected,
        onChange: setSelected,
        label: (row) => text.select + " · " + row.name,
      }}
      filters={
        <InlineFilters
          label={text.filters}
          density={density}
          applyLabel={text.apply}
          resetLabel={text.reset}
          search={{
            label: text.search,
            value: draft.query,
            onChange: (query) => setDraft((current) => ({ ...current, query })),
          }}
          filters={[
            {
              id: "state",
              label: text.status,
              value: draft.status,
              options: [
                { value: "", label: text.all },
                ...statuses.map((value) => ({ value, label: text[value] })),
              ],
              onChange: (status) =>
                setDraft((current) => ({ ...current, status })),
            },
          ]}
          onApply={() => {
            setApplied(draft);
            setPage(1);
          }}
          onReset={reset}
        />
      }
      pagination={
        <Pagination
          density={density}
          page={page}
          pageSize={pageSize}
          totalItems={matches.length}
          pageSizes={[2, 3, 6]}
          labels={paginationLabels(text)}
          onPageChange={setPage}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      }
    />
  );
}

function CardsMatrix({
  text,
  matrix = false,
}: {
  text: Text;
  matrix?: boolean;
}) {
  const density = useDensity();
  return (
    <div className={styles.grid} data-testid="cards">
      <KpiCard
        title={text.metrics}
        icon={icon_chart_column}
        detail={text.month}
        value="120"
      />
      {matrix && (
        <KpiCard
          title={text.metrics}
          icon={icon_chart_column}
          detailIcon={icon_arrow_up_right}
          trend="increase"
          detail={text.deltaUp}
          value="+25"
        />
      )}
      {matrix && (
        <KpiCard
          title={text.metrics}
          icon={icon_chart_column}
          detailIcon={icon_arrow_down_left}
          trend="decrease"
          detail={text.deltaDown}
          value="−12"
        />
      )}
      {(matrix
        ? (["inProgress", "approved", "notStarted"] as const)
        : (["inProgress"] as const)
      ).map((status) => (
        <ProjectCard
          key={status}
          icon={icon_building_2}
          title={text.project}
          description={text.projectDetail}
          owner={text.owner}
          status={<WorkBadge status={status} text={text} />}
          progress={
            <Progress
              label={text.done}
              density={density}
              value={{ inProgress: 75, approved: 100, notStarted: 0 }[status]}
            />
          }
        />
      ))}
      <BrigadeCard
        title={text.brigade}
        description={text.brigadeDetail}
        initials="04"
        density={density}
        contact={text.contact}
        status={text.active}
        tone="success"
      />
      {matrix && (
        <BrigadeCard
          title={text.brigade}
          description={text.brigadeDetail}
          initials="04"
          density={density}
          contact={text.contact}
          status={text.inactive}
        />
      )}
      {(matrix
        ? (["available", "low", "out"] as const)
        : (["available"] as const)
      ).map((status) => (
        <MaterialCard
          key={status}
          title={text.material}
          icon={icon_package}
          status={text[status]}
          updated={text.updated}
          tone={
            ({ available: "success", low: "warning", out: "error" } as const)[
              status
            ]
          }
          quantity={
            { available: "120", low: "4", out: "0" }[status] + " " + text.bags
          }
        />
      ))}
      {matrix && (
        <Card>
          <CardHeader>
            <CardTitle>{text.long}</CardTitle>
          </CardHeader>
          <CardContent>
            <CardDescription>{text.longName}</CardDescription>
          </CardContent>
          <CardFooter>
            <CardActions>
              <Button variant="secondary">{text.ready}</Button>
            </CardActions>
          </CardFooter>
        </Card>
      )}
    </div>
  );
}

function Feedback({ text, matrix = false }: { text: Text; matrix?: boolean }) {
  const density = useDensity();
  const [retry, setRetry] = useState(false);
  return (
    <div className={styles.grid}>
      <EmptyState
        title={text.empty}
        titleAs="h2"
        description={text.emptyDetail}
      />
      <EmptyState
        title={text.noResults}
        titleAs="h2"
        description={text.noResultsDetail}
        variant="no-results"
      />
      <LoadingState
        title={text.loading}
        variant="page"
        description={text.loadingDetail}
      />
      <LoadingState title={text.loading} />
      {retry ? (
        <LoadingState title={text.loading} />
      ) : (
        <EmptyState
          title={text.error}
          titleAs="h2"
          variant="error"
          icon={icon_circle_alert}
          action={
            <Button
              size={density === "mobile" ? "l" : "m"}
              onClick={() => setRetry(true)}
            >
              {text.retry}
            </Button>
          }
        />
      )}
      {matrix && (
        <>
          <EmptyState
            title={text.network}
            titleAs="h2"
            variant="error"
            icon={icon_wifi_off}
          />
          <EmptyState
            title={text.missing}
            titleAs="h2"
            variant="error"
            icon={icon_search}
          />
          <EmptyState
            title={text.denied}
            titleAs="h2"
            variant="error"
            icon={icon_lock}
          />
        </>
      )}
    </div>
  );
}

function Showcase({ text }: { text: Text }) {
  return (
    <>
      <CardsMatrix text={text} />
      <InteractiveTable text={text} />
      <div className={styles.line}>
        {statuses.map((status) => (
          <WorkBadge key={status} status={status} text={text} />
        ))}
      </div>
      <Feedback text={text} />
    </>
  );
}

function Pager({
  text,
  start,
  total,
  density,
}: {
  text: Text;
  start: number;
  total: number;
  density: Density;
}) {
  const [page, setPage] = useState(start);
  const [size, setSize] = useState(10);
  return (
    <Pagination
      density={density}
      page={page}
      pageSize={size}
      totalItems={total}
      pageSizes={[10, 25]}
      labels={paginationLabels(text)}
      onPageChange={setPage}
      onPageSizeChange={(size) => {
        setSize(size);
        setPage(1);
      }}
    />
  );
}

function TableMatrix({ text }: { text: Text }) {
  const density = useDensity();
  const [loading, setLoading] = useState(false);
  const [selectedIds, onChange] = useState<ReadonlySet<string>>(
    new Set(["work-02"]),
  );
  const rows = records(text).slice(0, 3);
  const fixture = {
    getRowId,
    columns: columns(text),
    density,
    mobileRecord: (row: Work) => record(row, text, false),
  };
  return (
    <div className={styles.stack}>
      <DataTable
        title={text.table}
        rows={rows}
        state={{ kind: "ready" }}
        {...fixture}
        scrollLabel={text.scroll}
        selection={{
          selectedIds,
          onChange,
          columnLabel: text.selection,
          controlLabel: text.select,
          label: (row) => text.select + " · " + row.name,
        }}
        mobileRecord={(row, { selected }) => record(row, text, selected)}
      />
      <DataTable
        title={text.materials}
        rows={[
          { id: "material-01", quantity: "120", status: text.available },
          { id: "material-02", quantity: "4", status: text.low },
          { id: "material-03", quantity: "0", status: text.out },
        ]}
        state={{ kind: "ready" }}
        density={density}
        getRowId={(row) => row.id}
        columns={[
          { id: "material", header: text.materials, cell: () => text.material },
          {
            id: "quantity",
            header: text.quantity,
            variant: "number",
            cell: (row) => row.quantity + " " + text.bags,
          },
          { id: "status", header: text.status, cell: (row) => row.status },
        ]}
        mobileRecord={(row) => (
          <MobileRecord
            title={text.material}
            value={row.quantity + " " + text.bags}
            status={row.status}
          />
        )}
      />
      <DataTable
        title={text.empty}
        rows={[]}
        state={{
          kind: "empty",
          content: (
            <EmptyState
              title={text.empty}
              description={text.emptyDetail}
              layout="embedded"
            />
          ),
        }}
        {...fixture}
      />
      <DataTable
        title={text.loading}
        rows={[]}
        state={{
          kind: "loading",
          content: (
            <LoadingState
              title={text.loading}
              description={text.loadingDetail}
              variant="embedded"
            />
          ),
        }}
        {...fixture}
      />
      <DataTable
        title={text.error}
        rows={[]}
        state={
          loading
            ? {
                kind: "loading",
                content: <LoadingState title={text.loading} />,
              }
            : {
                kind: "error",
                content: (
                  <EmptyState
                    title={text.error}
                    variant="error"
                    layout="embedded"
                    action={
                      <Button
                        size={density === "mobile" ? "l" : "m"}
                        onClick={() => setLoading(true)}
                      >
                        {text.retry}
                      </Button>
                    }
                  />
                ),
              }
        }
        {...fixture}
      />
    </div>
  );
}

function story(
  heading: keyof Text,
  render: (text: Text) => React.ReactNode,
): Story {
  return {
    render: (_, context) => {
      const preference: unknown = context.globals.language;
      const text = localized[isLanguage(preference) ? preference : "ru"];
      return (
        <main data-testid="data-display-page" className={styles.page}>
          <h1 className="bc-type-auth-heading-page">{text[heading]}</h1>
          {render(text)}
        </main>
      );
    },
  };
}
export const Interactive = story("title", (text) => <Showcase text={text} />);
export const Cards = story("cards", (text) => (
  <CardsMatrix text={text} matrix />
));
export const Badges = story("badges", (text) => (
  <div className={styles.line}>
    {statuses.map((status) => (
      <WorkBadge key={status} status={status} text={text} />
    ))}
  </div>
));
export const ProgressVariants = story("progress", (text) => (
  <div className={styles.grid}>
    {(["desktop", "mobile"] as const).map((density) => (
      <Card key={density} className={styles.stack}>
        <CardTitle>{text[density]}</CardTitle>
        {[0, 25, 50, 62.5, 75, 100].map((value) => (
          <Progress
            key={value}
            density={density}
            label={text.done}
            value={value}
          />
        ))}
      </Card>
    ))}
  </div>
));
export const CellsAndRows = story("cells", (text) => (
  <div className={styles.stack}>
    {(["desktop", "mobile"] as const).map((density) => (
      <Card key={density}>
        <CardTitle>{text[density]}</CardTitle>
        <table aria-label={text[density]} className={styles.cells}>
          <thead>
            <tr>
              <TableCell as="th" scope="col">
                {text.name}
              </TableCell>
              <TableCell as="th" scope="col" variant="number">
                {text.quantity}
              </TableCell>
              <TableCell as="th" scope="col">
                {text.status}
              </TableCell>
            </tr>
          </thead>
          <tbody>
            {records(text)
              .slice(0, 3)
              .map((row) => (
                <TableRow
                  key={row.id}
                  density={density}
                  selected={row.id === "work-02"}
                >
                  <TableCell>{row.name}</TableCell>
                  <TableCell variant="number">{row.quantity}</TableCell>
                  <TableCell variant="status">
                    <WorkBadge status={row.status} text={text} />
                  </TableCell>
                </TableRow>
              ))}
          </tbody>
        </table>
      </Card>
    ))}
  </div>
));
function RecordRows({ text }: { text: Text }) {
  const density = useDensity();
  const desktop = density === "desktop";
  return (
    <Card>
      <CardTitle>{text.cells}</CardTitle>
      <table aria-label={text.cells} className={styles.cells}>
        <thead>
          <tr>
            <TableCell as="th" scope="col">
              {text.name}
            </TableCell>
            {desktop && (
              <>
                <TableCell as="th" scope="col">
                  {text.location}
                </TableCell>
                <TableCell as="th" scope="col" variant="number">
                  {text.quantity}
                </TableCell>
              </>
            )}
            <TableCell as="th" scope="col">
              {text.status}
            </TableCell>
          </tr>
        </thead>
        <tbody>
          {records(text)
            .slice(0, 3)
            .map((row, index) => (
              <TableRow
                key={row.id}
                density={density}
                layout="record"
                selected={index === 1}
              >
                {desktop ? (
                  <>
                    <TableCell>{row.name}</TableCell>
                    <TableCell tone="secondary">{row.location}</TableCell>
                    <TableCell variant="number">{row.quantity}</TableCell>
                  </>
                ) : (
                  <TableCell>
                    <TableRowSummary
                      title={row.name}
                      description={row.location}
                      value={row.quantity}
                    />
                  </TableCell>
                )}
                {index === 2 ? (
                  <TableCell variant="caption" tone="success">
                    {text.available}
                  </TableCell>
                ) : (
                  <TableCell variant="status">
                    <WorkBadge status={row.status} text={text} />
                  </TableCell>
                )}
              </TableRow>
            ))}
        </tbody>
      </table>
    </Card>
  );
}
export const RowCompositions = story("cells", (text) => (
  <RecordRows text={text} />
));
export const MobileRecords = story("records", (text) => (
  <div className={styles.grid}>
    {records(text)
      .slice(0, 3)
      .map((row) => (
        <div key={row.id}>{record(row, text, row.id === "work-02")}</div>
      ))}
    <MobileRecord
      title={text.longName}
      description={text.blockOne}
      value="120"
      status={<WorkBadge status="inProgress" text={text} />}
      actions={
        <span style={{ display: "flex", color: "var(--bc-text-secondary)" }}>
          <Icon icon={icon_chevron_right} decorative size={20} />
        </span>
      }
    />
    <MobileRecord
      title={text.material}
      description={text.updated}
      value={"120 " + text.bags}
      status={text.available}
      statusTone="success"
      actions={
        <span style={{ display: "flex", color: "var(--bc-text-secondary)" }}>
          <Icon icon={icon_chevron_right} decorative size={20} />
        </span>
      }
    />
  </div>
));
export const PaginationStates = story("pages", (text) => (
  <div className={styles.grid}>
    {(["desktop", "mobile"] as const).map((density) => (
      <Card key={density}>
        <CardTitle>{text[density]}</CardTitle>
        {[1, 6, 12, 0].map((page) => (
          <Pager
            key={page}
            text={text}
            start={page}
            density={density}
            total={page ? 120 : 0}
          />
        ))}
      </Card>
    ))}
  </div>
));
export const TableStates = story("table", (text) => (
  <TableMatrix text={text} />
));
export const FeedbackStates = story("feedback", (text) => (
  <Feedback text={text} matrix />
));
export const Filters = story("filters", (text) => (
  <>
    <InteractiveTable text={text} />
    <InlineFilters
      label={text.disabled}
      search={{ label: text.search, value: "", onChange: () => {} }}
      applyLabel={text.apply}
      resetLabel={text.reset}
      onApply={() => {}}
      onReset={() => {}}
      disabled
    />
  </>
));
export const LongLocalizedContent = story("long", (text) => (
  <Showcase text={text} />
));
LongLocalizedContent.globals = { language: "ky" };
