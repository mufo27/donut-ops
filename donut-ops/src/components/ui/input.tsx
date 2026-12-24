"use client";

import * as React from "react";
import InputBase from "@mui/material/InputBase";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => (
  <InputBase
    inputRef={ref}
    type={type}
    fullWidth
    className={cn(
      "flex h-9 w-full rounded-xl border border-transparent bg-muted/70 px-3 py-1 text-sm transition-colors file:border-0 placeholder:text-muted-foreground focus-within:border-primary/40 focus-within:bg-card focus-within:ring-2 focus-within:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 dark:border-border/60",
      className,
    )}
    inputProps={props}
    sx={{
      fontFamily: "inherit",
      fontSize: "inherit",
      color: "inherit",
      "& input": {
        padding: 0,
        height: "100%",
      },
    }}
  />
));
Input.displayName = "Input";

export { Input };
