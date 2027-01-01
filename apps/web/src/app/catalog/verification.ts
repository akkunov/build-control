import type { FormEvent } from "react";

// Acknowledgement belongs to the values reviewed, including the basis.
export function resetVerification(event: FormEvent<HTMLFormElement>) {
  const input = event.currentTarget.elements.namedItem("verified");
  if (input instanceof HTMLInputElement && event.target !== input)
    input.checked = false;
}
