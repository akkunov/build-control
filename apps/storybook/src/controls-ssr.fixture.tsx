import {
  Input,
  Checkbox,
  RadioGroup,
  Select,
  Button,
  Switch,
} from "@build-control/ui";

const text = {
  first: "Первое поле",
  second: "Второе поле",
  choice: "Выбор",
  mixed: "Частичный выбор",
  switch: "Переключатель",
  action: "Применить",
};
const options = [{ value: "one", label: text.first }];
export default function ControlsSsrFixture() {
  return (
    <>
      <Input label={text.first} defaultValue={text.first} />
      <Input label={text.second} error={text.second} />
      <Select label={text.choice} options={options} />
      <Checkbox label={text.mixed} indeterminate />
      <RadioGroup label={text.choice} options={options} />
      <Switch label={text.switch} />
      <Button>{text.action}</Button>
    </>
  );
}
