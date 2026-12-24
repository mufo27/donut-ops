"use client";

import * as React from "react";
import MuiTabs from "@mui/material/Tabs";
import MuiTab from "@mui/material/Tab";
import { cn } from "@/lib/utils";

interface TabsContextValue {
  value: string;
  setValue: (value: string) => void;
}

const TabsContext = React.createContext<TabsContextValue | null>(null);

function useTabsContext() {
  const ctx = React.useContext(TabsContext);
  if (!ctx) {
    throw new Error("Tabs components must be used inside <Tabs>");
  }
  return ctx;
}

interface TabsProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
}

const Tabs = React.forwardRef<HTMLDivElement, TabsProps>(
  (
    {
      value: controlledValue,
      defaultValue = "",
      onValueChange,
      className,
      children,
      ...props
    },
    ref,
  ) => {
    const [uncontrolledValue, setUncontrolledValue] =
      React.useState(defaultValue);
    const isControlled = controlledValue !== undefined;
    const value = isControlled ? controlledValue : uncontrolledValue;

    const setValue = React.useCallback(
      (next: string) => {
        if (!isControlled) setUncontrolledValue(next);
        onValueChange?.(next);
      },
      [isControlled, onValueChange],
    );

    return (
      <TabsContext.Provider value={{ value, setValue }}>
        <div ref={ref} className={className} {...props}>
          {children}
        </div>
      </TabsContext.Provider>
    );
  },
);
Tabs.displayName = "Tabs";

const TabsList = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => {
  const { value, setValue } = useTabsContext();

  return (
    <MuiTabs
      ref={ref}
      value={value || false}
      onChange={(_e, next) => {
        if (typeof next === "string") setValue(next);
      }}
      variant="scrollable"
      scrollButtons="auto"
      allowScrollButtonsMobile
      slotProps={{ indicator: { style: { display: "none" } } }}
      className={cn(
        "inline-flex min-h-9 max-w-full flex-wrap items-center rounded-xl bg-muted/80 p-1 text-muted-foreground",
        className,
      )}
      sx={{
        minHeight: 36,
        "& .MuiTabs-flexContainer": {
          flexWrap: "wrap",
          gap: "2px",
        },
      }}
      {...(props as React.ComponentProps<typeof MuiTabs>)}
    >
      {children}
    </MuiTabs>
  );
});
TabsList.displayName = "TabsList";

interface TabsTriggerProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "value"> {
  value: string;
}

const TabsTrigger = React.forwardRef<HTMLButtonElement, TabsTriggerProps>(
  ({ className, value, disabled, children, onClick, ...props }, ref) => {
    const ctx = useTabsContext();
    const active = ctx.value === value;

    return (
      <MuiTab
        ref={ref as React.Ref<HTMLDivElement>}
        component="button"
        type="button"
        role="tab"
        value={value}
        disabled={disabled}
        aria-selected={active}
        data-state={active ? "active" : "inactive"}
        onClick={(e: React.MouseEvent<HTMLButtonElement>) => {
          onClick?.(e);
          if (!e.defaultPrevented && !disabled) ctx.setValue(value);
        }}
        label={
          <span className="inline-flex items-center justify-center gap-2">
            {children}
          </span>
        }
        className={cn(
          "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-1 text-sm font-medium transition-all focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-sm",
          className,
        )}
        sx={{
          minHeight: 28,
          minWidth: "auto",
          padding: "4px 14px",
          textTransform: "none",
          fontFamily: "inherit",
          color: "inherit",
          opacity: disabled ? 0.5 : 1,
        }}
        {...(props as any)}
      />
    );
  },
);
TabsTrigger.displayName = "TabsTrigger";

interface TabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

const TabsContent = React.forwardRef<HTMLDivElement, TabsContentProps>(
  ({ className, value, children, ...props }, ref) => {
    const ctx = useTabsContext();
    if (ctx.value !== value) return null;

    return (
      <div
        ref={ref}
        role="tabpanel"
        data-state="active"
        className={cn("mt-4 focus-visible:outline-none", className)}
        {...props}
      >
        {children}
      </div>
    );
  },
);
TabsContent.displayName = "TabsContent";

export { Tabs, TabsList, TabsTrigger, TabsContent };
