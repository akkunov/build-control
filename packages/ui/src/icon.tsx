import type { iconNames } from "./icons.generated";
import styles from "./icon.module.css";

export type IconName = (typeof iconNames)[number];
export type IconDefinition = {
  readonly name: IconName;
  readonly viewBox: "0 0 24 24";
  readonly paths: readonly {
    readonly d: string;
    readonly width: string;
    readonly cap: "round" | "square" | "butt";
    readonly join: "round" | "bevel" | "miter";
  }[];
};

type IconProps = { icon: IconDefinition } & (
  { decorative: true; label?: never } | { decorative?: false; label: string }
);

export function Icon({ icon, decorative, label }: IconProps) {
  return (
    <svg
      className={styles.icon}
      viewBox={icon.viewBox}
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      focusable="false"
      role={decorative ? undefined : "img"}
      aria-hidden={decorative ? true : undefined}
      aria-label={label}
    >
      {icon.paths.map(({ d, width, cap, join }, index) => (
        <path
          key={index}
          d={d}
          strokeWidth={width}
          strokeLinecap={cap}
          strokeLinejoin={join}
        />
      ))}
    </svg>
  );
}
