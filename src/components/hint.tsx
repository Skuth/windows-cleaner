"use client";

import type { ComponentProps, ReactElement } from "react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface HintProps {
  /** What the control does, written as an action. */
  label: string;
  side?: ComponentProps<typeof TooltipContent>["side"];
  children: ReactElement;
}

/**
 * The tooltip every clickable control carries. It never captures the pointer: it closes as soon
 * as the pointer leaves the control, on click, on scroll and on Esc.
 */
export function Hint({ label, side = "top", children }: HintProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} sideOffset={6} className="pointer-events-none">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
