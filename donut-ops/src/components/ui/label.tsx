"use client";

import * as React from "react";
import FormLabel from "@mui/material/FormLabel";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const labelVariants = cva(
  "text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
);

const Label = React.forwardRef<
  HTMLLabelElement,
  React.LabelHTMLAttributes<HTMLLabelElement> &
    VariantProps<typeof labelVariants>
>(({ className, ...props }, ref) => (
  <FormLabel
    ref={ref}
    component="label"
    className={cn(labelVariants(), className)}
    sx={{ fontFamily: "inherit", color: "inherit" }}
    {...(props as React.ComponentProps<typeof FormLabel>)}
  />
));
Label.displayName = "Label";

export { Label };
