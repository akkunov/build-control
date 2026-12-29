"use client";
import { useSearchParams } from "next/navigation";
import { Fragment, type ReactNode } from "react";

// Reinitialize screens that read tenant, filters or selection on mount.
export default function RouteTemplate({ children }: { children: ReactNode }) {
  const params = useSearchParams();
  return <Fragment key={params.toString()}>{children}</Fragment>;
}
