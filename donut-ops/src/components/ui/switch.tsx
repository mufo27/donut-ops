"use client";

import * as React from "react";
import MuiSwitch from "@mui/material/Switch";
import { cn } from "@/lib/utils";

export interface SwitchProps extends Omit<
  React.ComponentPropsWithoutRef<typeof MuiSwitch>,
  "onChange"
> {
  onCheckedChange?: (checked: boolean) => void;
  onChange?: (
    event: React.ChangeEvent<HTMLInputElement>,
    checked: boolean,
  ) => void;
}

const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, onCheckedChange, onChange, ...props }, ref) => (
    <MuiSwitch
      ref={ref}
      size="small"
      className={cn("shrink-0", className)}
      onChange={(event, checked) => {
        onChange?.(event, checked);
        onCheckedChange?.(checked);
      }}
      {...props}
    />
  ),
);
Switch.displayName = "Switch";

export { Switch };
