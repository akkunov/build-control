import { Suspense, use, useEffect, useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Button as ControlButton,
  IconButton as ControlIconButton,
  Input as ControlInput,
  Select as ControlSelect,
  Checkbox as ControlCheckbox,
  Radio as ControlRadio,
  RadioGroup,
  Switch as ControlSwitch,
  type ButtonVariant,
  type ControlSize,
  type Density,
} from "@build-control/ui";
import {
  icon_copy,
  icon_plus,
  icon_download,
} from "@build-control/ui/control-icons";
import { isLanguage, type Language } from "@build-control/i18n/locale";
import { getTranslator, type Key } from "@build-control/i18n/messages";
import styles from "./controls-story.module.css";

const sections = [
  "button",
  "iconButton",
  "input",
  "select",
  "checkbox",
  "radio",
  "switch",
] as const;
type Family = (typeof sections)[number];
const keys = [
  ...sections,
  "controls",
  "variants",
  "states",
  "nativeForm",
  "title",
  "choice",
  "first",
  "second",
  "third",
  "fourth",
  "disabledOption",
  "placeholder",
  "choose",
  "help",
  "error",
  "longLabel",
  "loading",
  "action",
  "secondary",
  "destructive",
  "ghost",
  "reset",
  "mixed",
  "enable",
  "copy",
  "example",
  "desktop",
  "mobile",
  "ordinary",
  "invalid",
  "readOnly",
  "disabled",
  "filled",
  "on",
  "off",
] as const satisfies readonly Key<"controls">[];
type Text = (key: (typeof keys)[number]) => string;
async function labels(language: Language): Promise<Text> {
  const translate = await getTranslator(language, "controls");
  const entries = await Promise.all(
    keys.map(async (key) => [key, await translate(key)] as const),
  );
  const messages = new Map(entries);
  return (key) => {
    const message = messages.get(key);
    if (message === undefined)
      throw new Error("Missing controls label: " + key);
    return message;
  };
}
const copy = { ru: labels("ru"), ky: labels("ky") };
const variants: readonly ButtonVariant[] = [
  "primary",
  "secondary",
  "destructive",
  "ghost",
];
const sizes: readonly ControlSize[] = ["s", "m", "l"];
const densities: readonly Density[] = ["desktop", "mobile"];

function options(text: Text) {
  return [
    { value: "one", label: text("first") },
    { value: "two", label: text("second") },
    { value: "three", label: text("third") },
    { value: "four", label: text("fourth") },
    { value: "unavailable", label: text("disabledOption"), disabled: true },
  ];
}

function NativeExample({ text }: { text: Text }) {
  const [density, setDensity] = useState<Density>("desktop");
  useEffect(() => {
    const query = matchMedia("(width < 768px)");
    const update = () => setDensity(query.matches ? "mobile" : "desktop");
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const [loading, setLoading] = useState(false);
  const [activation, setActivation] = useState(0);
  const [selection, setSelection] = useState("one");
  const [title, setTitle] = useState("");
  const [radio, setRadio] = useState("one");
  const [switchOn, setSwitchOn] = useState(false);
  const [mixed, setMixed] = useState(true);
  const [submissions, setSubmissions] = useState(0);
  return (
    <section aria-labelledby="native-title" className={styles.panel}>
      <h2 id="native-title" className="bc-type-auth-heading-section">
        {text("nativeForm")}
      </h2>
      <form
        aria-labelledby="native-title"
        data-testid="control-form"
        data-submissions={submissions}
        data-activations={activation}
        onSubmit={(event) => {
          event.preventDefault();
          setSubmissions((count) => count + 1);
        }}
        onReset={() => {
          setSelection("one");
          setTitle("");
          setRadio("one");
          setSwitchOn(false);
          setMixed(true);
        }}
      >
        <div className={styles.formGrid}>
          <ControlInput
            name="title"
            density={density}
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
            label={text("title")}
            placeholder={text("placeholder")}
            helperText={text("help")}
            autoComplete="off"
            required
          />
          <ControlSelect
            name="selection"
            density={density}
            label={text("choice")}
            options={options(text)}
            value={selection}
            onChange={(event) => setSelection(event.currentTarget.value)}
          />
          <ControlInput
            name="readonly"
            density={density}
            label={text("readOnly")}
            value={text("example")}
            readOnly
          />
          <ControlSelect
            name="readonlySelect"
            density={density}
            label={text("readOnly")}
            options={options(text)}
            value="two"
            readOnly
          />
          <div className={styles.stack}>
            <ControlCheckbox
              name="check"
              density={density}
              value="yes"
              data-testid="mixed"
              label={text("longLabel")}
              indeterminate={mixed}
              onChange={() => setMixed(false)}
            />
            <ControlSwitch
              name="switch"
              density={density}
              value="yes"
              label={text("enable")}
              checked={switchOn}
              onChange={(event) => setSwitchOn(event.currentTarget.checked)}
            />
          </div>
          <RadioGroup
            name="radio"
            density={density}
            label={text("radio")}
            value={radio}
            onValueChange={setRadio}
            options={options(text)}
          />
        </div>
        <div className={styles.row}>
          <ControlButton
            data-testid="loading-target"
            loading={loading}
            icon={icon_plus}
            onClick={() => setActivation((count) => count + 1)}
          >
            {text("secondary")}
          </ControlButton>
          <ControlButton
            variant="secondary"
            aria-pressed={loading}
            onClick={() => setLoading(!loading)}
          >
            {text("loading")}
          </ControlButton>
          <ControlButton type="submit">{text("action")}</ControlButton>
          <ControlButton type="reset" variant="ghost">
            {text("reset")}
          </ControlButton>
          <ControlIconButton label={text("copy")} icon={icon_copy} />
        </div>
      </form>
    </section>
  );
}

function ButtonMatrix({ text, iconOnly }: { text: Text; iconOnly: boolean }) {
  const words = {
    primary: text("action"),
    secondary: text("secondary"),
    destructive: text("destructive"),
    ghost: text("ghost"),
  };
  return (
    <>
      <h3 className="bc-type-auth-heading-card">{text("variants")}</h3>
      {sizes.map((size) => (
        <div key={size} className={styles.row} data-matrix-size={size}>
          <code>{size.toUpperCase()}</code>
          {iconOnly ? (
            <>
              <ControlIconButton
                size={size}
                label={text("copy")}
                icon={icon_copy}
              />
              <ControlIconButton
                size={size}
                variant="ghost"
                label={text("ghost")}
                icon={icon_download}
              />
            </>
          ) : (
            variants.map((variant) => (
              <ControlButton
                key={variant}
                size={size}
                variant={variant}
                {...(variant === "primary" ? { icon: icon_plus } : {})}
              >
                {words[variant]}
              </ControlButton>
            ))
          )}
        </div>
      ))}
      <h3 className="bc-type-auth-heading-card">{text("states")}</h3>
      <div className={styles.row}>
        {iconOnly ? (
          <>
            <ControlIconButton label={text("copy")} icon={icon_copy} disabled />
            <ControlIconButton label={text("copy")} icon={icon_copy} loading />
          </>
        ) : (
          <>
            <ControlButton disabled>{text("disabled")}</ControlButton>
            <ControlButton loading>{text("loading")}</ControlButton>
          </>
        )}
      </div>
    </>
  );
}

function FamilyMatrix({ family, text }: { family: Family; text: Text }) {
  return (
    <section data-family={family} className={styles.panel}>
      <h2 className="bc-type-auth-heading-section">{text(family)}</h2>
      {family === "button" || family === "iconButton" ? (
        <ButtonMatrix text={text} iconOnly={family === "iconButton"} />
      ) : (
        <div className={styles.formGrid}>
          {densities.map((density) => (
            <div className={styles.stack} key={density}>
              <h3 className="bc-type-auth-heading-card">{text(density)}</h3>
              {family === "input" && (
                <>
                  <ControlInput
                    density={density}
                    label={text("ordinary")}
                    placeholder={text("placeholder")}
                    helperText={text("help")}
                  />
                  <ControlInput
                    density={density}
                    label={text("invalid")}
                    defaultValue={text("example")}
                    error={text("error")}
                  />
                  <ControlInput
                    density={density}
                    label={text("readOnly")}
                    value={text("example")}
                    readOnly
                  />
                  <ControlInput
                    density={density}
                    label={text("disabled")}
                    defaultValue={text("example")}
                    disabled
                  />
                </>
              )}
              {family === "select" && (
                <>
                  <ControlSelect
                    density={density}
                    label={text("ordinary")}
                    placeholder={text("choose")}
                    options={options(text)}
                  />
                  <ControlSelect
                    density={density}
                    label={text("invalid")}
                    defaultValue="one"
                    error={text("error")}
                    options={options(text)}
                  />
                  <ControlSelect
                    density={density}
                    label={text("readOnly")}
                    value="two"
                    readOnly
                    options={options(text)}
                  />
                  <ControlSelect
                    density={density}
                    label={text("disabled")}
                    defaultValue="one"
                    disabled
                    options={options(text)}
                  />
                </>
              )}
              {family === "checkbox" && (
                <>
                  <ControlCheckbox density={density} label={text("off")} />
                  <ControlCheckbox
                    density={density}
                    label={text("on")}
                    defaultChecked
                  />
                  <ControlCheckbox
                    density={density}
                    label={text("mixed")}
                    indeterminate
                  />
                  <ControlCheckbox
                    density={density}
                    label={text("disabled")}
                    disabled
                    defaultChecked
                  />
                </>
              )}
              {family === "radio" && (
                <>
                  <RadioGroup
                    density={density}
                    label={text("choice")}
                    options={options(text)}
                    defaultValue="one"
                  />
                  <ControlRadio
                    density={density}
                    label={text("disabled")}
                    disabled
                    defaultChecked
                  />
                </>
              )}
              {family === "switch" && (
                <>
                  <ControlSwitch density={density} label={text("off")} />
                  <ControlSwitch
                    density={density}
                    label={text("on")}
                    defaultChecked
                  />
                  <ControlSwitch
                    density={density}
                    label={text("disabled")}
                    disabled
                    defaultChecked
                  />
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Controls({
  language,
  family,
}: {
  language: Language;
  family?: Family | undefined;
}) {
  const text = use(copy[language]);
  return (
    <main className={styles.page} data-testid="controls-page">
      <h1 className="bc-type-auth-heading-page">
        {family ? text(family) : text("controls")}
      </h1>
      {family ? (
        <FamilyMatrix family={family} text={text} />
      ) : (
        <>
          <NativeExample text={text} />
          {sections.map((section) => (
            <FamilyMatrix key={section} family={section} text={text} />
          ))}
        </>
      )}
    </main>
  );
}
const meta = {
  title: "Build Control/Controls",
  component: Controls,
} satisfies Meta<typeof Controls>;
export default meta;
type Story = StoryObj<typeof meta>;
function story(family?: Family): Story {
  return {
    args: { language: "ru", family },
    render: (args, { globals }) => (
      <Suspense fallback={null}>
        <Controls
          {...args}
          language={isLanguage(globals.language) ? globals.language : "ru"}
        />
      </Suspense>
    ),
  };
}
export const Playground = story();
export const Button = story("button");
export const IconButton = story("iconButton");
export const Input = story("input");
export const Select = story("select");
export const Checkbox = story("checkbox");
export const Radio = story("radio");
export const Switch = story("switch");
