"use client";

import * as React from "react";
import Divider from "@mui/material/Divider";
import { cn } from "@/lib/utils";

export interface SeparatorProps extends React.HTMLAttributes<HTMLHRElement> {
  orientation?: "horizontal" | "vertical";
  decorative?: boolean;
}

const Separator = React.forwardRef<HTMLHRElement, SeparatorProps>(
  (
    { className, orientation = "horizontal", decorative = true, ...props },
    ref,
  ) => (
    <Divider
      ref={ref}
      orientation={orientation}
      flexItem={orientation === "vertical"}
      aria-hidden={decorative ? true : undefined}
      role={decorative ? "none" : "separator"}
      className={cn(
        "shrink-0 border-border bg-border",
        orientation === "horizontal" ? "h-[1px] w-full" : "h-full w-[1px]",
        className,
      )}
      {...props}
    />
  ),
);
Separator.displayName = "Separator";

export { Separator };
