"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import MuiButton from "@mui/material/Button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-border bg-card hover:bg-muted hover:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-muted hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-10 px-6",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

type MuiVariant = "contained" | "outlined" | "text";
type MuiColor = "primary" | "secondary" | "error" | "inherit";

function mapMuiProps(variant: ButtonProps["variant"]): {
  muiVariant: MuiVariant;
  muiColor: MuiColor;
} {
  switch (variant) {
    case "destructive":
      return { muiVariant: "contained", muiColor: "error" };
    case "outline":
      return { muiVariant: "outlined", muiColor: "inherit" };
    case "secondary":
      return { muiVariant: "contained", muiColor: "secondary" };
    case "ghost":
      return { muiVariant: "text", muiColor: "inherit" };
    case "link":
      return { muiVariant: "text", muiColor: "primary" };
    case "default":
    default:
      return { muiVariant: "contained", muiColor: "primary" };
  }
}

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant = "default", size = "default", asChild = false, ...props },
    ref,
  ) => {
    if (asChild) {
      return (
        <Slot
          className={cn(buttonVariants({ variant, size, className }))}
          ref={ref}
          {...props}
        />
      );
    }

    const { muiVariant, muiColor } = mapMuiProps(variant);
    const muiSize =
      size === "sm" ? "small" : size === "lg" ? "large" : "medium";

    return (
      <MuiButton
        ref={ref}
        variant={muiVariant}
        color={muiColor}
        size={muiSize}
        disableRipple={variant === "link"}
        className={cn(buttonVariants({ variant, size, className }))}
        sx={{
          minWidth: size === "icon" ? 36 : undefined,
          textTransform: "none",
          fontFamily: "inherit",
        }}
        {...(props as React.ComponentProps<typeof MuiButton>)}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
