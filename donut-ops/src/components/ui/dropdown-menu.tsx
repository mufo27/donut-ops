"use client";

import * as React from "react";
import MuiMenu from "@mui/material/Menu";
import MuiMenuItem from "@mui/material/MenuItem";
import MuiListSubheader from "@mui/material/ListSubheader";
import MuiDivider from "@mui/material/Divider";
import { cn } from "@/lib/utils";

interface DropdownContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  anchorEl: HTMLElement | null;
  setAnchorEl: (el: HTMLElement | null) => void;
}

const DropdownContext = React.createContext<DropdownContextValue | null>(null);

function useDropdownContext() {
  const ctx = React.useContext(DropdownContext);
  if (!ctx) {
    throw new Error(
      "DropdownMenu components must be used inside <DropdownMenu>",
    );
  }
  return ctx;
}

interface DropdownMenuProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  children?: React.ReactNode;
}

function DropdownMenu({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  children,
}: DropdownMenuProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const [anchorEl, setAnchorEl] = React.useState<HTMLElement | null>(null);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange],
  );

  return (
    <DropdownContext.Provider value={{ open, setOpen, anchorEl, setAnchorEl }}>
      {children}
    </DropdownContext.Provider>
  );
}

const DropdownMenuGroup = ({ children }: { children?: React.ReactNode }) => (
  <>{children}</>
);

interface DropdownMenuTriggerProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  asChild?: boolean;
}

const DropdownMenuTrigger = React.forwardRef<
  HTMLButtonElement,
  DropdownMenuTriggerProps
>(({ asChild = false, onClick, children, ...props }, ref) => {
  const ctx = useDropdownContext();

  const handleOpen = (target: HTMLElement) => {
    ctx.setAnchorEl(target);
    ctx.setOpen(!ctx.open);
  };

  if (asChild && React.isValidElement(children)) {
    const childProps = children.props as {
      onClick?: React.MouseEventHandler;
    };
    return React.cloneElement(children as React.ReactElement<any>, {
      ...props,
      ref,
      "aria-haspopup": "menu",
      "aria-expanded": ctx.open,
      onClick: (e: React.MouseEvent<HTMLElement>) => {
        childProps.onClick?.(e);
        onClick?.(e as React.MouseEvent<HTMLButtonElement>);
        if (!e.defaultPrevented) handleOpen(e.currentTarget);
      },
    });
  }

  return (
    <button
      ref={ref}
      type="button"
      aria-haspopup="menu"
      aria-expanded={ctx.open}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented) handleOpen(e.currentTarget);
      }}
      {...props}
    >
      {children}
    </button>
  );
});
DropdownMenuTrigger.displayName = "DropdownMenuTrigger";

interface DropdownMenuContentProps
  extends React.HTMLAttributes<HTMLDivElement> {
  align?: "start" | "center" | "end";
  sideOffset?: number;
}

const DropdownMenuContent = React.forwardRef<
  HTMLDivElement,
  DropdownMenuContentProps
>(({ className, align = "start", sideOffset = 4, children, ...props }, ref) => {
  const ctx = useDropdownContext();
  const horizontal =
    align === "end" ? "right" : align === "center" ? "center" : "left";

  return (
    <MuiMenu
      anchorEl={ctx.anchorEl}
      open={ctx.open && Boolean(ctx.anchorEl)}
      onClose={() => ctx.setOpen(false)}
      anchorOrigin={{ vertical: "bottom", horizontal }}
      transformOrigin={{ vertical: "top", horizontal }}
      slotProps={{
        paper: {
          ref,
          className: cn(
            "z-50 min-w-[10rem] max-w-[calc(100vw-1rem)] overflow-y-auto rounded-md border bg-popover text-popover-foreground shadow-md",
            className,
          ),
          sx: {
            mt: `${sideOffset}px`,
            backgroundImage: "none",
            fontFamily: "inherit",
          },
          ...(props as Record<string, unknown>),
        },
        list: {
          dense: true,
          sx: { padding: "4px" },
        },
      }}
    >
      {children}
    </MuiMenu>
  );
});
DropdownMenuContent.displayName = "DropdownMenuContent";

interface DropdownMenuItemProps
  extends Omit<React.LiHTMLAttributes<HTMLLIElement>, "onSelect"> {
  inset?: boolean;
  disabled?: boolean;
  onSelect?: (event: Event) => void;
}

const DropdownMenuItem = React.forwardRef<HTMLLIElement, DropdownMenuItemProps>(
  ({ className, inset, disabled, onClick, onSelect, ...props }, ref) => {
    const ctx = useDropdownContext();

    return (
      <MuiMenuItem
        ref={ref}
        disabled={disabled}
        onClick={(e) => {
          onClick?.(e);
          if (onSelect) {
            const synth = new Event("select", { cancelable: true });
            onSelect(synth);
            if (synth.defaultPrevented) return;
          }
          if (!e.defaultPrevented) ctx.setOpen(false);
        }}
        className={cn(
          "relative flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors [&_svg]:size-4",
          inset && "pl-8",
          className,
        )}
        sx={{
          fontFamily: "inherit",
          fontSize: "0.875rem",
          gap: "8px",
          borderRadius: "4px",
        }}
        {...(props as React.ComponentProps<typeof MuiMenuItem>)}
      />
    );
  },
);
DropdownMenuItem.displayName = "DropdownMenuItem";

const DropdownMenuLabel = React.forwardRef<
  HTMLLIElement,
  React.HTMLAttributes<HTMLLIElement> & { inset?: boolean }
>(({ className, inset, color: _color, ...props }, ref) => (
  <MuiListSubheader
    ref={ref}
    component="li"
    className={cn(
      "px-2 py-1.5 text-sm font-semibold",
      inset && "pl-8",
      className,
    )}
    sx={{
      fontFamily: "inherit",
      color: "inherit",
      lineHeight: 1.4,
      backgroundColor: "transparent",
    }}
    {...props}
  />
));
DropdownMenuLabel.displayName = "DropdownMenuLabel";

const DropdownMenuSeparator = React.forwardRef<
  HTMLHRElement,
  React.HTMLAttributes<HTMLHRElement>
>(({ className, ...props }, ref) => (
  <MuiDivider
    ref={ref}
    className={cn("-mx-1 my-1 h-px bg-muted", className)}
    {...props}
  />
));
DropdownMenuSeparator.displayName = "DropdownMenuSeparator";

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuGroup,
};
