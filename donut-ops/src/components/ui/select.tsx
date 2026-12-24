"use client";

import * as React from "react";
import MuiMenu from "@mui/material/Menu";
import MuiMenuItem from "@mui/material/MenuItem";
import MuiListSubheader from "@mui/material/ListSubheader";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface SelectContextValue {
  value: string;
  onValueChange: (value: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  anchorEl: HTMLElement | null;
  setAnchorEl: (el: HTMLElement | null) => void;
  disabled?: boolean;
  listboxId: string;
  labels: Record<string, React.ReactNode>;
  registerLabel: (value: string, label: React.ReactNode) => void;
}

const SelectContext = React.createContext<SelectContextValue | null>(null);

function useSelectContext() {
  const ctx = React.useContext(SelectContext);
  if (!ctx) {
    throw new Error("Select components must be used inside <Select>");
  }
  return ctx;
}

function collectLabels(
  node: React.ReactNode,
  out: Record<string, React.ReactNode>,
) {
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as {
      value?: string;
      children?: React.ReactNode;
    };
    if (
      (child.type as { displayName?: string })?.displayName === "SelectItem" &&
      typeof props.value === "string"
    ) {
      out[props.value] = props.children;
      return;
    }
    if (props.children) {
      collectLabels(props.children, out);
    }
  });
}

interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  name?: string;
  children?: React.ReactNode;
}

function Select({
  value: controlledValue,
  defaultValue = "",
  onValueChange,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  disabled,
  name,
  children,
}: SelectProps) {
  const listboxId = React.useId();
  const [uncontrolledValue, setUncontrolledValue] =
    React.useState(defaultValue);
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const [anchorEl, setAnchorEl] = React.useState<HTMLElement | null>(null);
  const [labels, setLabels] = React.useState<Record<string, React.ReactNode>>(
    {},
  );

  const isValueControlled = controlledValue !== undefined;
  const value = isValueControlled ? controlledValue : uncontrolledValue;

  const isOpenControlled = controlledOpen !== undefined;
  const open = isOpenControlled ? controlledOpen : uncontrolledOpen;

  const handleValueChange = React.useCallback(
    (next: string) => {
      if (!isValueControlled) setUncontrolledValue(next);
      onValueChange?.(next);
    },
    [isValueControlled, onValueChange],
  );

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isOpenControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isOpenControlled, onOpenChange],
  );

  const registerLabel = React.useCallback(
    (itemValue: string, label: React.ReactNode) => {
      setLabels((prev) =>
        prev[itemValue] === label ? prev : { ...prev, [itemValue]: label },
      );
    },
    [],
  );

  // Pre-collect SelectItem labels so SelectValue renders cleanly before opening
  const staticLabels = React.useMemo(() => {
    const map: Record<string, React.ReactNode> = {};
    collectLabels(children, map);
    return map;
  }, [children]);

  const mergedLabels = React.useMemo(
    () => ({ ...staticLabels, ...labels }),
    [staticLabels, labels],
  );

  return (
    <SelectContext.Provider
      value={{
        value,
        onValueChange: handleValueChange,
        open,
        setOpen,
        anchorEl,
        setAnchorEl,
        disabled,
        listboxId,
        labels: mergedLabels,
        registerLabel,
      }}
    >
      {name ? <input type="hidden" name={name} value={value} /> : null}
      {children}
    </SelectContext.Provider>
  );
}

const SelectGroup = ({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div role="group" className={className} {...props}>
    {children}
  </div>
);

interface SelectValueProps {
  placeholder?: React.ReactNode;
  className?: string;
}

function SelectValue({ placeholder, className }: SelectValueProps) {
  const { value, labels } = useSelectContext();
  const display = value !== "" && value in labels ? labels[value] : undefined;

  return (
    <span className={cn("line-clamp-1 truncate text-left", className)}>
      {display !== undefined ? (
        display
      ) : (
        <span className="text-muted-foreground">{placeholder}</span>
      )}
    </span>
  );
}

const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement>
>(({ className, children, disabled, onClick, ...props }, ref) => {
  const ctx = useSelectContext();
  const isDisabled = disabled ?? ctx.disabled;

  return (
    <button
      ref={(node) => {
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
        if (node && ctx.anchorEl !== node) ctx.setAnchorEl(node);
      }}
      type="button"
      role="combobox"
      aria-expanded={ctx.open}
      aria-controls={ctx.listboxId}
      aria-haspopup="listbox"
      disabled={isDisabled}
      data-state={ctx.open ? "open" : "closed"}
      onClick={(e) => {
        onClick?.(e);
        if (!e.defaultPrevented && !isDisabled) {
          ctx.setAnchorEl(e.currentTarget);
          ctx.setOpen(!ctx.open);
        }
      }}
      className={cn(
        "flex min-w-0 h-9 w-full items-center justify-between whitespace-nowrap rounded-md border border-input bg-card px-3 py-2 text-sm shadow-sm ring-offset-background placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1",
        className,
      )}
      {...props}
    >
      {children}
      <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
    </button>
  );
});
SelectTrigger.displayName = "SelectTrigger";

interface SelectContentProps extends React.HTMLAttributes<HTMLDivElement> {
  position?: "item-aligned" | "popper";
}

const SelectContent = React.forwardRef<HTMLDivElement, SelectContentProps>(
  ({ className, children, position: _pos = "popper", ...props }, ref) => {
    const ctx = useSelectContext();
    const minWidth = ctx.anchorEl?.offsetWidth;

    return (
      <MuiMenu
        anchorEl={ctx.anchorEl}
        open={ctx.open && Boolean(ctx.anchorEl)}
        onClose={() => ctx.setOpen(false)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
      slotProps={{
        paper: {
          ref,
          className: cn(
            "max-w-[calc(100vw-1rem)] max-h-96 min-w-[8rem] rounded-md border bg-popover text-popover-foreground shadow-md",
            className,
          ),
          sx: {
            mt: "4px",
            minWidth: minWidth ? Math.max(minWidth, 128) : 128,
            backgroundImage: "none",
            fontFamily: "inherit",
          },
          ...(props as Record<string, unknown>),
        },
        list: {
          id: ctx.listboxId,
          dense: true,
          role: "listbox",
          sx: { padding: "4px" },
        },
      }}
    >
        {children}
      </MuiMenu>
    );
  },
);
SelectContent.displayName = "SelectContent";

const SelectLabel = React.forwardRef<
  HTMLLIElement,
  React.HTMLAttributes<HTMLLIElement>
>(({ className, color: _color, ...props }, ref) => (
  <MuiListSubheader
    ref={ref}
    component="li"
    className={cn("px-2 py-1.5 text-sm font-semibold", className)}
    sx={{
      fontFamily: "inherit",
      color: "inherit",
      lineHeight: 1.4,
      backgroundColor: "transparent",
    }}
    {...props}
  />
));
SelectLabel.displayName = "SelectLabel";

interface SelectItemProps extends React.LiHTMLAttributes<HTMLLIElement> {
  value: string;
  disabled?: boolean;
}

const SelectItem = React.forwardRef<HTMLLIElement, SelectItemProps>(
  ({ className, value, disabled, children, onClick, ...props }, ref) => {
    const ctx = useSelectContext();
    const selected = ctx.value === value;

    React.useEffect(() => {
      ctx.registerLabel(value, children);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value, children]);

    return (
      <MuiMenuItem
        ref={ref}
        role="option"
        aria-selected={selected}
        selected={selected}
        disabled={disabled}
        onClick={(e) => {
          onClick?.(e);
          if (!e.defaultPrevented && !disabled) {
            ctx.onValueChange(value);
            ctx.setOpen(false);
          }
        }}
        className={cn(
          "relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none",
          className,
        )}
        sx={{
          fontFamily: "inherit",
          fontSize: "0.875rem",
          borderRadius: "4px",
        }}
        {...(props as React.ComponentProps<typeof MuiMenuItem>)}
      >
        <span className="truncate">{children}</span>
        {selected ? (
          <span className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center">
            <Check className="h-4 w-4" />
          </span>
        ) : null}
      </MuiMenuItem>
    );
  },
);
SelectItem.displayName = "SelectItem";

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
};
