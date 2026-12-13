import { Button, Checkbox, IconButton, Input, Select } from "@build-control/ui";
import { icon_copy } from "@build-control/ui/icons";

const label = "Контроль типов";
export const negativeCases = [
  // @ts-expect-error IconButton requires an accessible name.
  <IconButton icon={icon_copy} />,
  // @ts-expect-error Explicit Figma sizes exclude xl.
  <Button size="xl">{label}</Button>,
  // @ts-expect-error Native single selection only.
  <Select label={label} options={[]} multiple />,
  // @ts-expect-error Read-only selection requires its controlled value.
  <Select label={label} options={[]} readOnly />,
  // @ts-expect-error Checkbox is a separate component with native semantics.
  <Input label={label} type="checkbox" />,
  // @ts-expect-error Mixed is an independent boolean, not a native checked value.
  <Checkbox label={label} checked="mixed" />,
];
