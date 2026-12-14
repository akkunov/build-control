import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { isLanguage, type Language } from "@build-control/i18n/locale";
import { getTranslator } from "@build-control/i18n/messages";
import { Card, TableCell, TableRow } from "@build-control/ui";
import styles from "./data-display-story.module.css";
async function strings(language: Language) {
  const translate = await getTranslator(language, "dataDisplay");
  return {
    material: await translate("material"),
    bags: await translate("bags"),
    available: await translate("available"),
  };
}
const ru = await strings("ru");
const ky = await strings("ky");
const localized = { ru, ky };
const meta = { title: "Build Control/Data Display Material" } satisfies Meta;
export default meta;
function MaterialRows({ text }: { text: typeof ru }) {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <main data-testid="data-display-page" className={styles.page}>
      {(["desktop", "mobile"] as const).map((density) => (
        <Card key={density}>
          <input
            type="checkbox"
            aria-label={text.material}
            checked={selected === density}
            onChange={() => setSelected(selected === density ? null : density)}
          />
          <table className={styles.cells} aria-label={text.material}>
            <tbody>
              <TableRow density={density} selected={selected === density}>
                <TableCell>{text.material}</TableCell>
                <TableCell variant="number">120 {text.bags}</TableCell>
                <TableCell>{text.available}</TableCell>
              </TableRow>
            </tbody>
          </table>
        </Card>
      ))}
    </main>
  );
}
export const Rows: StoryObj<typeof meta> = {
  render: (_, context) => {
    const preference: unknown = context.globals.language;
    return (
      <MaterialRows
        text={localized[isLanguage(preference) ? preference : "ru"]}
      />
    );
  },
};
