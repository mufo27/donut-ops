"use client";

import * as React from "react";
import MuiAvatar from "@mui/material/Avatar";
import { cn } from "@/lib/utils";

const Avatar = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <MuiAvatar
    ref={ref}
    variant="rounded"
    className={cn(
      "relative flex h-9 w-9 shrink-0 overflow-hidden rounded-lg",
      className,
    )}
    sx={{
      width: 36,
      height: 36,
      borderRadius: "0.5rem",
      bgcolor: "primary.main",
      color: "primary.contrastText",
      fontFamily: "inherit",
    }}
    {...props}
  />
));
Avatar.displayName = "Avatar";

const AvatarImage = React.forwardRef<
  HTMLImageElement,
  React.ImgHTMLAttributes<HTMLImageElement>
>(({ className, alt = "", ...props }, ref) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img
    ref={ref}
    alt={alt}
    className={cn("aspect-square h-full w-full object-cover", className)}
    {...props}
  />
));
AvatarImage.displayName = "AvatarImage";

const AvatarFallback = React.forwardRef<
  HTMLSpanElement,
  React.HTMLAttributes<HTMLSpanElement>
>(({ className, ...props }, ref) => (
  <span
    ref={ref}
    className={cn(
      "flex h-full w-full items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground",
      className,
    )}
    {...props}
  />
));
AvatarFallback.displayName = "AvatarFallback";

export { Avatar, AvatarImage, AvatarFallback };
