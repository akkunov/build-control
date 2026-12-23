import { captureDirector } from "./director-capture.mjs";

// Read-only UI fixtures. Never submit a decision or mutate the seeded DB.
export async function captureVariants(source, origin) {
  const page = await source.context().newPage();
  let approved = false;
  try {
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.route("**/api/v1/auth/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/command")) return route.abort();
      if (!/projects\/(storage|transfers)\/query$/.test(path))
        return route.continue();
      // Reuse the browser's pinned local HTTPS connection for the scoped read.
      const req = route.request();
      const data = await source.evaluate(
        async ({ path, method, headers, body }) => {
          const result = await fetch(path, { method, headers, body });
          if (!result.ok) throw Error("Fixture read " + result.status);
          return result.json();
        },
        {
          path,
          method: req.method(),
          headers: Object.fromEntries(
            Object.entries(req.headers()).filter(
              ([k]) => k === "content-type" || k.startsWith("x-"),
            ),
          ),
          body: req.postData(),
        },
      );
      if (data.locations) {
        const place = data.locations.find((x) => x.name === "QA бригада");
        const next = data.people.find(
          (x) => x.role === "BRG" && x.id !== place.holderId,
        ) ?? {
          id: "af147883-5511-465d-a141-dd28658ffd31",
          name: "Тестовый получатель",
        };
        if (next)
          Object.assign(place, {
            successorId: next.id,
            successor: next.name,
            document: "QA-46",
            reason: "Смена ответственного",
          });
      } else {
        const row = data.movements.find((x) => x.document === "QA-RETURN-302");
        if (row)
          data.movements = [
            {
              ...row,
              approval: "DIR",
              approved,
              shipped: false,
              canceled: false,
              canApprove: false,
              received: "0",
              damaged: "0",
              remaining: row.quantity,
              events: [],
              document: "QA-32",
              from: "Объект А",
              to: "Объект Б",
              reason: "Передача между площадками",
            },
          ];
        const item = data.equipment.find((x) => x.number === "INS-0101");
        if (item) {
          item.condition = "SERVICE";
          item.serviceHistory.unshift({
            ...item.serviceHistory[0],
            kind: "SEND_SERVICE",
            document: "QA-27",
            reason: "Ремонт кабеля",
          });
        }
        const report = data.cases.find((x) => x.document === "QA-CASE-401");
        if (report)
          Object.assign(report, {
            stage: approved ? "INVESTIGATING" : "ESCALATED",
            canApprove: false,
            canPost: false,
            canReturn: false,
          });
      }
      await route.fulfill({ json: data });
    });
    const main = page.getByRole("main");
    const expand = async (text) =>
      main.locator("summary").filter({ hasText: text }).first().click();
    const shot = async (tag, focus) => {
      try {
        await focus.first().waitFor({ timeout: 6000 });
        await captureDirector(page, "fixture-" + tag, focus.first());
      } catch (error) {
        throw new Error(tag, { cause: error });
      }
    };
    for (const done of [false, true]) {
      approved = done;
      await page.goto(origin + "/requests");
      await expand("Возвраты и прямые передачи");
      await shot(
        done ? "allowed" : "route",
        main.getByRole("heading", {
          name: done ? "Передача разрешена" : "Передача между объектами",
          exact: true,
        }),
      );
      await expand("Расхождения по материалам");
      await expand("Остальные дела");
      await shot(
        done ? "investigation" : "conflict",
        main.getByText(done ? /^На проверке$/ : /Согласование недоступно/),
      );
    }
    await page.goto(origin + "/catalog");
    await expand("Оборудование и инструменты");
    await shot(
      "repair",
      main.getByRole("heading", { name: "Ремонт оборудования" }),
    );
    await page.goto(origin + "/storage");
    await main.getByRole("button", { name: /QA площадка/ }).click();
    await main
      .getByRole("button", { name: "Места хранения", exact: true })
      .click();
    await shot("pending", main.getByText(/Ожидается передача ·/));
  } finally {
    await page.close();
  }
}
