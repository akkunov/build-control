import { bodyType, type Density } from "../controls/field";
import { Icon, type IconDefinition } from "../icon";
import styles from "./advanced-overlay.module.css";

export type OverlayListAction = {
  id: string;
  label: string;
  icon: IconDefinition;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

/** Ordinary buttons, not an ARIA menu with an incomplete keyboard model. */
export function OverlayActionList({
  items,
  density = "desktop",
}: {
  items: readonly OverlayListAction[];
  density?: Density;
}) {
  return (
    <div className={styles.actionList} data-density={density}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={[bodyType[density], styles.listAction].join(" ")}
          data-destructive={item.destructive || undefined}
          disabled={item.disabled}
          onClick={item.onSelect}
        >
          <Icon icon={item.icon} decorative size={20} />
          <span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
