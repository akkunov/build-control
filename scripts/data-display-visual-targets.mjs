// DEV-02.3c — Visual adapter for data-display stories.
// Exposes target() which maps a story variant to a Playwright Locator (or null)
// for visual comparison. No shell, no file reads; DOM contract verified below.

export async function target(page, v) {
  const root = page.getByTestId("data-display-page");
  const i = v.density === "mobile" ? 1 : 0;

  switch (v.family) {
    case "Work Badge": {
      const variants = [
        "Not started",
        "In progress",
        "In review",
        "Approved",
        "Rejected",
      ];
      const label = variants.indexOf(v.state);
      if (label < 0) return null;
      return root.locator("span[data-variant]").nth(label);
    }

    case "Progress Bar": {
      const article = root.locator("article").nth(i);
      const label = String(v.state);
      const bar = article.locator(
        `[role="progressbar"][aria-valuenow="${label}"]`,
      );
      if ((await bar.count()) === 1) return bar.locator("..");
      return null;
    }

    case "Pagination": {
      const article = root.locator("article").nth(i);
      const navs = article.locator("nav");
      const states = ["First", "Middle", "Last"];
      const idx = states.indexOf(v.state);
      if (idx === -1) return null;
      return navs.nth(idx);
    }

    case "Table Cell": {
      const table = root.locator("table").nth(i);
      switch (v.state) {
        case "Header":
          return table.locator("th").first();
        case "Text":
        case "Number":
        case "Work status":
          return table
            .locator("tbody tr")
            .first()
            .locator("td")
            .nth(["Text", "Number", "Work status"].indexOf(v.state));
        default:
          return null;
      }
    }

    case "Table Row": {
      const table = root.locator("table").nth(i);
      switch (v.state) {
        case "Default":
          return table.locator("tbody tr").first();
        case "Hover": {
          const row = table.locator("tbody tr").nth(0);
          await row.hover();
          return row;
        }
        case "Selected":
          return table.locator("tbody tr").nth(1);
        case "Material default":
        case "Material hover":
        case "Material selected": {
          await root
            .getByRole("checkbox")
            .nth(i)
            .setChecked(v.state === "Material selected");
          const row = table.locator("tbody tr").first();
          if (v.state === "Material hover") await row.hover();
          return row;
        }
        default:
          return null;
      }
    }

    case "Mobile Record": {
      const work = root.locator("article").nth(0);

      const material = root.locator("article").nth(3);
      if (v.state === "Work") return work;
      if (v.state === "Material") return material;
      return null;
    }

    case "KPI Card": {
      const order = ["Neutral", "Increase", "Decrease"];
      const idx = order.indexOf(v.state);
      if (idx === -1) return null;
      return root.locator("article").nth(idx);
    }

    case "Project Card": {
      const order = ["Active", "Completed", "Planned"];
      const idx = order.indexOf(v.state);
      if (idx === -1) return null;
      return root.locator("article").nth(idx + 3);
    }

    case "Brigade Card": {
      const order = ["Active", "Inactive"];
      const idx = order.indexOf(v.state);
      if (idx === -1) return null;
      return root.locator("article").nth(idx + 6);
    }

    case "Material Card": {
      const order = ["Available", "Low stock", "Out of stock"];
      const idx = order.indexOf(v.state);
      if (idx === -1) return null;
      return root.locator("article").nth(idx + 8);
    }

    case "Data Table": {
      const order = ["Works", "Materials", "Empty", "Loading", "Error"];
      const idx = order.indexOf(v.state);
      if (idx === -1) return null;
      return root.locator(":scope > div > article").nth(idx);
    }

    case "Loading": {
      const order = ["Page", "Inline"];
      const idx = order.indexOf(v.state);
      if (idx === -1) return null;
      return root.locator('[role="status"]').nth(idx);
    }

    case "Empty State": {
      const order = ["No data", "No results"];
      const idx = order.indexOf(v.state);
      if (idx === -1) return null;
      return root.locator("section").nth(idx);
    }

    case "Error State": {
      const order = ["Server", "Network", "Not found", "Forbidden"];
      const idx = order.indexOf(v.state);
      if (idx === -1) return null;
      // offset 2: first two sections are Error/Loading, error states start at 2
      return root.locator("section").nth(idx + 2);
    }

    default:
      return null;
  }
}
