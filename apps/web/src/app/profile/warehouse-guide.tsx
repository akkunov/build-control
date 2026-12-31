import type { Context } from "./model";
import { shiftDocuments } from "./shift";
import { ShiftChecks } from "./shift-documents";
import type { SupplyView } from "../../widgets/shell/supply-routes";
import { Columns, Group, Note, Pair, Row, type Glyph } from "./parts";

const ru = {
  byDocument: "Проверить по документу",
  forRole: "Права по назначению",
  rule: {
    receipts: [
      ["Поставка", "Сверить с накладной"],
      ["Резерв", "По согласованной строке заявки"],
      ["Отправка", "Подтверждает склад"],
      ["Получение", "Подтверждает получатель"],
      ["Возврат", "По фактическому количеству и состоянию"],
    ],
    transfers: [
      ["Отправитель", "Склад отправления"],
      ["Получатель", "Принимающая сторона"],
      ["Из резерва", "После согласования"],
      ["Недовоз или повреждение", "Зафиксировать отдельно при приёмке"],
    ],
    equipment: [
      ["Учёт", "По инвентарному номеру"],
      ["Возврат", "Сверить номер, комплект и состояние"],
      ["Осмотр", "Проверить назначение специалиста"],
      ["Допуск после ремонта", "Нужно новое заключение по последней приёмке"],
    ],
    catalog: [
      ["Карточки", "Просмотр"],
      ["Единица измерения", "Из каталога"],
      ["Остаток", "По назначенным складам"],
      [
        "Пополнение",
        "Сообщите ответственному позицию, единицу и недостающее количество",
      ],
    ],
    quarantine: [
      ["Повреждение", "Изолировать и оформить акт"],
      ["До решения", "Выдача запрещена"],
      ["Собственное расхождение", "Нужна независимая проверка"],
      ["Списание", "Только по решению и акту"],
    ],
    inventory: [
      ["Охват", "Все места назначенного склада"],
      ["Начало обхода", "Проверить основание и участников"],
      ["Замер", "Внести фактическое количество по месту"],
      ["Разница", "Пересчитать. Повторные замеры одного места не суммируются"],
    ],
    reports: [
      ["Область", "По назначенным местам"],
      ["Движения", "По документам"],
      ["Выгрузка", "После повторной проверки доступа"],
      ["Исправление", "В исходном документе"],
    ],
    handover: [
      ["Основание", "Смена ответственного"],
      ["Охват", "Все места хранения"],
      ["Участники", "Указаны в плане проверки"],
      ["Выход из профиля", "Ответственный за склад не меняется"],
    ],
  },
} as const;
type Rule = keyof typeof ru.rule;
const ky: {
  byDocument: string;
  forRole: string;
  rule: Record<Rule, [string, string][]>;
} = {
  byDocument: "Документ боюнча текшерүү",
  forRole: "Дайындоого жараша укуктар",
  rule: {
    receipts: [
      ["Жеткирүү", "Коштомо кагаз менен салыштыруу"],
      ["Резерв", "Өтүнмөнүн макулдашылган сабы боюнча"],
      ["Жөнөтүү", "Кампа ырастайт"],
      ["Алуу", "Алуучу ырастайт"],
      ["Кайтаруу", "Чыныгы санына жана абалына жараша"],
    ],
    transfers: [
      ["Жөнөтүүчү", "Жөнөткөн кампа"],
      ["Алуучу", "Кабыл алуучу тарап"],
      ["Резервден", "Макулдашкандан кийин"],
      ["Кем же бузук келгенде", "Кабыл алууда өзүнчө белгилөө"],
    ],
    equipment: [
      ["Эсеп", "Инвентардык номери боюнча"],
      ["Кайтаруу", "Номерин, толуктугун жана абалын салыштыруу"],
      ["Кароо", "Адистин дайындалышын текшерүү"],
      [
        "Оңдоодон кийин уруксат",
        "Акыркы кабыл алуу боюнча жаңы корутунду керек",
      ],
    ],
    catalog: [
      ["Карточкалар", "Көрүү"],
      ["Өлчөө бирдиги", "Каталогдон"],
      ["Калдык", "Дайындалган кампалар боюнча"],
      [
        "Толуктоо",
        "Аталышын, бирдигин жана жетишпеген санын жооптуу адамга айтыңыз",
      ],
    ],
    quarantine: [
      ["Бузулуу", "Бөлүп коюу жана акт түзүү"],
      ["Чечим чыкканга чейин", "Берүүгө тыюу салынат"],
      ["Өзүңүздөгү айырма", "Көз карандысыз текшерүү керек"],
      ["Эсептен чыгаруу", "Чечим жана акт боюнча гана"],
    ],
    inventory: [
      ["Камтуу", "Дайындалган кампадагы бардык жайлар"],
      ["Кыдырууну баштоо", "Негизин жана катышуучуларды текшерүү"],
      ["Өлчөө", "Жай боюнча чыныгы санын киргизүү"],
      ["Айырма", "Кайра санаңыз. Бир жайдагы кайталап өлчөөлөр кошулбайт"],
    ],
    reports: [
      ["Чөйрө", "Дайындалган жайлар боюнча"],
      ["Кыймылдар", "Документтер боюнча"],
      ["Жүктөө", "Укук кайра текшерилгенден кийин"],
      ["Оңдоо", "Баштапкы документте"],
    ],
    handover: [
      ["Негиз", "Жооптуу адамдын алмашуусу"],
      ["Камтуу", "Бардык сактоо жайлары"],
      ["Катышуучулар", "Текшерүү планында көрсөтүлгөн"],
      ["Профилден чыгуу", "Кампага жооптуу адам өзгөрбөйт"],
    ],
  },
};
type Topic = {
  id: Rule;
  title: string;
  detail: string;
  icon: Glyph;
  links: SupplyView[];
};
function topics({ l, caption }: Context): Topic[] {
  return [
    {
      id: "receipts",
      title: l.receive,
      detail: l.receiveHint,
      icon: "receive",
      links: ["receipts", "reserve", "issue"],
    },
    {
      id: "transfers",
      title: caption("transfers"),
      detail: l.movesHint,
      icon: "moves",
      links: ["transfers", "quarantine"],
    },
    {
      id: "equipment",
      title: l.tools,
      detail: l.toolsHint,
      icon: "tools",
      links: ["equipment", "quarantine"],
    },
    {
      id: "catalog",
      title: l.catalog,
      detail: l.catalogHint,
      icon: "layers",
      links: ["catalog", "stock", "reserve"],
    },
    {
      id: "quarantine",
      title: caption("quarantine"),
      detail: l.quarantineHint,
      icon: "shield",
      links: ["quarantine", "equipment", "inventory"],
    },
    {
      id: "inventory",
      title: caption("inventory"),
      detail: l.countHint,
      icon: "count",
      links: ["inventory", "stock"],
    },
    {
      id: "reports",
      title: l.logs,
      detail: l.logsHint,
      icon: "logs",
      links: [],
    },
    {
      id: "handover",
      title: l.handover,
      detail: l.handoverHint,
      icon: "rights",
      links: ["inventory"],
    },
  ];
}
function current(c: Context) {
  const id = c.place.view === "handover" ? "handover" : c.place.id;
  return topics(c).find((t) => t.id === id);
}
export function ruleTitle(c: Context) {
  return current(c)?.title ?? c.l.powers;
}
export function Rules({ c }: { c: Context }) {
  const { l, go, place, language, assigned, stock, caption, reports, w } = c;
  const copy = language === "ky" ? ky : ru;
  const scope = (
    <Group>
      <Row title={l.shift} icon="shift" to={() => go("shift")} />
      <Row title={l.checkScope} icon="rights" to={() => go("change")} />
      <Row title={l.contact} icon="contact" to={() => go("contact")} />
      <Row title={l.visibility} icon="lock" to={() => go("visibility")} />
      <Row title={w.notices} icon="bell" to={c.inbox} />
    </Group>
  );
  const entry = place.view === "powers" ? undefined : current(c);
  if (!entry)
    return (
      <Columns
        c={c}
        main={
          <Group title={l.grant}>
            {topics(c).map((t) => (
              <Row
                key={t.id}
                title={t.title}
                detail={t.detail}
                icon={t.icon}
                to={() =>
                  t.id === "handover" ? go("handover") : go("rule", t.id)
                }
              />
            ))}
          </Group>
        }
        side={
          <>
            <Note title={l.area}>{l.scopeHint}</Note>
            {scope}
          </>
        }
      />
    );
  const handover =
    entry.id === "handover"
      ? c.resources.map((warehouse) => ({
          warehouse,
          ...shiftDocuments(c.supply, c.profile.warehouseEvents ?? [], {
            warehouseId: warehouse.id,
          }),
        }))
      : [];
  return (
    <Columns
      c={c}
      main={
        <>
          {handover.length > 0 && (
            <Group title={l.beforeHandover}>
              {handover.map(({ warehouse, documents, controls }) => (
                <Row
                  key={warehouse.id}
                  title={warehouse.name}
                  icon="warehouse"
                  detail={[
                    l.documents + " · " + documents.length,
                    l.checks + " · " + controls.length,
                  ].join(" · ")}
                  to={() => go("resource", warehouse.id)}
                />
              ))}
            </Group>
          )}
          {entry.id === "handover" && (
            <ShiftChecks c={c} events={handover.flatMap((h) => h.controls)} />
          )}
          <Group title={copy.forRole}>
            <Pair title={l.warehouse}>{assigned}</Pair>
            {copy.rule[entry.id].map(([name, value]) => (
              <Pair key={name} title={name}>
                {value}
              </Pair>
            ))}
          </Group>
          <Note title={entry.title}>{entry.detail}</Note>
        </>
      }
      side={
        <>
          <Group title={copy.byDocument}>
            {entry.links.map((v) => (
              <Row key={v} title={caption(v)} icon={entry.icon} to={stock(v)} />
            ))}
            {entry.id === "reports" && (
              <>
                <Row title={w.reports} icon="logs" to={reports} />
                <Row
                  title={l.journal}
                  icon="journal"
                  to={reports + "&report=R03"}
                />
              </>
            )}
          </Group>
          {scope}
        </>
      }
    />
  );
}
