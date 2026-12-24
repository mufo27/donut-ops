"use client";

import * as React from "react";
import MuiTable from "@mui/material/Table";
import MuiTableContainer from "@mui/material/TableContainer";
import MuiTableHead from "@mui/material/TableHead";
import MuiTableBody from "@mui/material/TableBody";
import MuiTableRow from "@mui/material/TableRow";
import MuiTableCell from "@mui/material/TableCell";
import { cn } from "@/lib/utils";

const Table = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement>
>(({ className, ...props }, ref) => (
  <MuiTableContainer className="relative min-w-0 w-full overflow-auto overscroll-x-contain">
    <MuiTable
      ref={ref}
      size="small"
      className={cn("w-full caption-bottom text-sm", className)}
      sx={{ fontFamily: "inherit" }}
      {...props}
    />
  </MuiTableContainer>
));
Table.displayName = "Table";

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <MuiTableHead
    ref={ref}
    className={cn("[&_tr]:border-b [&_tr]:border-border/50", className)}
    {...props}
  />
));
TableHeader.displayName = "TableHeader";

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <MuiTableBody
    ref={ref}
    className={cn("[&_tr:last-child]:border-0", className)}
    {...props}
  />
));
TableBody.displayName = "TableBody";

const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <MuiTableRow
    ref={ref}
    hover
    className={cn(
      "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted",
      className,
    )}
    {...props}
  />
));
TableRow.displayName = "TableRow";

const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <MuiTableCell
    ref={ref}
    component="th"
    variant="head"
    className={cn(
      "h-10 px-4 text-left align-middle text-xs font-medium text-muted-foreground",
      className,
    )}
    sx={{ fontFamily: "inherit", color: "inherit" }}
    {...(props as React.ComponentProps<typeof MuiTableCell>)}
  />
));
TableHead.displayName = "TableHead";

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <MuiTableCell
    ref={ref}
    component="td"
    variant="body"
    className={cn("px-3 py-2.5 align-middle", className)}
    sx={{ fontFamily: "inherit", color: "inherit" }}
    {...(props as React.ComponentProps<typeof MuiTableCell>)}
  />
));
TableCell.displayName = "TableCell";

export { Table, TableHeader, TableBody, TableHead, TableRow, TableCell };
