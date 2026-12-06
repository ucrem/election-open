import type { ComponentPropsWithoutRef } from "react";

type OutboundLinkProps = Omit<ComponentPropsWithoutRef<"a">, "target" | "rel">;

export function OutboundLink(props: OutboundLinkProps) {
  return <a {...props} target="_blank" rel="noopener noreferrer" />;
}
