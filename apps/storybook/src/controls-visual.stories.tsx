import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Button,
  IconButton,
  Input,
  Select,
  Checkbox,
  Radio,
  Switch,
  type ButtonVariant,
  type ControlSize,
  type Density,
} from "@build-control/ui";
import { icon_download, icon_plus } from "@build-control/ui/control-icons";
import { icon_search, icon_trash_2 } from "@build-control/ui/icons";
import styles from "./controls-visual.module.css";

type Fixture = {
  id: string;
  component:
    | "Button"
    | "IconButton"
    | "Input"
    | "Select"
    | "Checkbox"
    | "Radio"
    | "Switch";
  state: string;
  props: {
    size?: ControlSize;
    variant?: ButtonVariant;
    density?: Density;
    disabled?: boolean;
    loading?: boolean;
    readOnly?: boolean;
    defaultChecked?: boolean;
    indeterminate?: boolean;
  };
  text: string;
  label: string;
  error?: string;
  options: string[];
  width: number;
};

const icons = {
  primary: icon_plus,
  secondary: icon_plus,
  destructive: icon_trash_2,
  ghost: icon_download,
};

function Control({ fixture }: { fixture: Fixture }) {
  const { component, props, state, text, label, error } = fixture;
  const button = {
    size: props.size ?? "m",
    disabled: props.disabled,
    loading: props.loading ?? false,
  };
  const density = props.density ?? "desktop";
  const disabled = props.disabled ?? false;
  const choice = {
    density,
    disabled,
    label: text,
    defaultChecked: props.defaultChecked,
  };
  switch (component) {
    case "Button": {
      const variant = props.variant ?? "primary";
      return (
        <Button {...button} variant={variant} icon={icons[variant]}>
          {text}
        </Button>
      );
    }
    case "IconButton": {
      const variant = props.variant === "ghost" ? "ghost" : "secondary";
      return (
        <IconButton
          {...button}
          variant={variant}
          label={label}
          icon={variant === "ghost" ? icon_download : icon_search}
        />
      );
    }
    case "Input":
      return (
        <Input
          {...{ density, disabled, label, error }}
          readOnly={props.readOnly}
          {...(state === "Filled" || state === "ReadOnly" || state === "Error"
            ? { defaultValue: text }
            : { placeholder: text })}
        />
      );
    case "Select": {
      const options = fixture.options.map((option, index) => ({
        label: option,
        value: String(index),
      }));
      const common = { density, disabled, label, error, options };
      if (props.readOnly) return <Select {...common} readOnly value="0" />;
      if (state === "Filled" || state === "Error")
        return <Select {...common} defaultValue="0" />;
      return <Select {...common} placeholder={text} />;
    }
    case "Checkbox":
      return (
        <Checkbox {...choice} indeterminate={props.indeterminate ?? false} />
      );
    case "Radio":
      return <Radio {...choice} name={fixture.id} value={fixture.id} />;
    case "Switch":
      return <Switch {...choice} />;
  }
}

function Cases() {
  // The browser test supplies the source text and IDs from the read-only HANDOFF.
  const { ds05VisualFixtures = [] } = window as Window & {
    ds05VisualFixtures?: Fixture[];
  };
  return (
    <main className={styles.grid}>
      {ds05VisualFixtures.map((fixture) => (
        <section key={fixture.id}>
          <code>
            {fixture.id} · {fixture.state}
          </code>
          <div
            className={styles.crop}
            data-fixture={fixture.id}
            style={{ width: fixture.width }}
          >
            <Control fixture={fixture} />
          </div>
        </section>
      ))}
    </main>
  );
}

const meta = {
  title: "Build Control/DS-05 Visual QA",
  component: Cases,
} satisfies Meta<typeof Cases>;
export default meta;
export const SourceCases: StoryObj<typeof meta> = {};
