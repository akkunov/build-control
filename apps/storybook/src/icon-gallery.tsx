import { Icon } from "@build-control/ui";
import * as icons from "@build-control/ui/icons";
import styles from "./gallery.module.css";

const glyphs = Object.values(icons).filter((item) => "paths" in item);

export default function IconGalleryContent({ label }: { label: string }) {
  return (
    <>
      <p>
        <Icon icon={icons.icon_arrow_left} label={label} />
      </p>
      <ul className={styles.grid}>
        {glyphs.map((icon) => (
          <li key={icon.name}>
            <Icon icon={icon} decorative />
            <code>{icon.name}</code>
          </li>
        ))}
      </ul>
    </>
  );
}
