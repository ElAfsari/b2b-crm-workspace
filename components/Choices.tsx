import type { ComponentProps } from "react";

type Props = { label: string; values: readonly string[] } & ComponentProps<"select">;

export function Choices({ label, values, ...select }: Props) {
  return (
    <select aria-label={label} {...select}>
      {values.map((value) => (
        <option key={value} value={value}>
          {value || "All"}
        </option>
      ))}
    </select>
  );
}
