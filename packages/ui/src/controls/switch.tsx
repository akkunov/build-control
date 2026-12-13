import { Choice, type ChoiceProps } from "./choice";
import styles from "./controls.module.css";

export type SwitchProps = ChoiceProps;
export function Switch(props: SwitchProps) {
  return (
    <Choice {...props} kind="switch">
      <span className={styles.thumb} />
    </Choice>
  );
}
