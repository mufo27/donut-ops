"use client";
import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  CircleDot,
  Bell,
  ChevronDown,
  LogOut,
  Store,
  Warehouse,
  Menu,
  X,
  Globe,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ModeToggle } from "@/components/mode-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { roleLabel } from "@/lib/rbac";
import { api } from "@/lib/client";
import { useOutlet, useViewScope } from "@/hooks/useOutlet";
import { setOutlet, setViewScope, type ViewKind } from "@/lib/outletStore";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

import { navigation } from "@/lib/navigation";
import { Search, Star, PanelLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
export default function AppShell({
  user,
  children,
}: {
  user: {
    id: string;
    name: string;
    roleName: string;
    outletId: string | null;
    outletName: string | null;
    region: string | null;
    scopeOutlets: string[] | null;
    permissions: string[];
  };
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const isAdmin = user.roleName === "HQ_ADMIN";
  // ตัวย่อจากชื่อ + สกุล (เช่น "วิไล จันทะคัด" → "วจ")
  const initials = (() => {
    const parts = (user.name || "").trim().split(/\s+/).filter(Boolean);
    const s = `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`;
    return s || "ผู้";
  })();
  const place =
    user.outletName ?? (user.region ? `โซน${user.region}` : "ทั้งเครือข่าย");
  const identity = `${roleLabel(user.roleName)} · ${place}`;

  const viewScope = useViewScope();
  const effectiveViewKind: ViewKind =
    user.roleName === "ACCOUNTANT" ? viewScope.kind : "all";
  const items = navigation(
    user.roleName,
    user.permissions,
    false,
    effectiveViewKind,
  );
  const currentPage = navigation(
    user.roleName,
    user.permissions,
    false,
    effectiveViewKind,
  ).find((n) => n.key === pathname);
  const storage = "branchflow.nav." + user.id;
  const [collapsed, collapse] = useState(false);
  const [favorites, favorite] = useState<string[]>([]);
  const [searching, search] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    collapse(localStorage.getItem(storage + ".collapsed") === "1");
    try {
      const keys = JSON.parse(localStorage.getItem(storage) ?? "[]");
      if (Array.isArray(keys)) favorite(keys);
    } catch {}
    const hotkey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setQuery("");
        search(true);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", hotkey);
    return () => window.removeEventListener("keydown", hotkey);
  }, [storage]);
  const pinned = items.filter((n) => favorites.includes(n.key));
  const sections = [...new Set(items.map((i) => i.section))];

  const { data: unread } = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => api<{ count: number }>("/notifications/unread-count"),
    refetchInterval: 20000,
  });
  const unreadCount = unread?.count ?? 0;

  const { data: mine } = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
  });
  const outlets = mine?.outlets ?? [];
  const isExecutive = user.roleName === "EXECUTIVE";
  const isGlobal = user.scopeOutlets === null;
  const canSwitch =
    !isExecutive && !isAdmin && (isGlobal || outlets.length > 1);
  const current = useOutlet();
  useEffect(() => {
    if (!mine) return;
    const VIEW_USER_KEY = "donutops.viewUser";
    const prevUser = localStorage.getItem(VIEW_USER_KEY);
    const userChanged = prevUser !== user.id;
    if (userChanged) localStorage.setItem(VIEW_USER_KEY, user.id);

    const ids = mine.outlets.map((o: any) => o.id);
    if (isGlobal) {
      // global: อนุญาตค่า null = ภาพรวมทั้งเครือข่าย (ค่าเริ่มต้น)
      if (!userChanged && (current === null || ids.includes(current))) return;
      setOutlet(null);
      return;
    }
    // NETWORK_MANAGER: เมื่อเข้าสู่ระบบใหม่ (หรือยังไม่มีค่าที่ถูกต้อง) ให้เริ่มที่ "ทั้งเขต" เสมอ
    if (user.roleName === "NETWORK_MANAGER") {
      const storeOutlets = mine.outlets.filter(
        (o: any) => o.type !== "DISTRIBUTION_CENTER",
      );
      const regions = Array.from(
        new Set<string>(
          storeOutlets.map((o: any) => String(o.region?.trim() || "ไม่ระบุเขต")),
        ),
      );
      const preferredRegion =
        user.region?.trim() && regions.includes(user.region.trim())
          ? user.region.trim()
          : (regions[0] ?? null);
      if (!userChanged) {
        if (
          viewScope.kind === "region" &&
          viewScope.region &&
          regions.includes(viewScope.region)
        ) {
          return;
        }
        if (current && ids.includes(current)) return;
      }
      if (preferredRegion) {
        setViewScope({
          kind: "region",
          outletId: null,
          region: preferredRegion,
        });
        return;
      }
    }
    // scoped: อนุญาตมุมมองทั้งเขตที่มีสาขาในสิทธิ์ หรือสาขาจริงในสิทธิ์เสมอ
    if (
      !userChanged &&
      viewScope.kind === "region" &&
      viewScope.region &&
      mine.outlets.some(
        (o: any) =>
          o.type !== "DISTRIBUTION_CENTER" &&
          (o.region?.trim() || "ไม่ระบุเขต") === viewScope.region,
      )
    ) {
      return;
    }
    if (!userChanged && current && ids.includes(current)) return;
    const pick =
      user.outletId && ids.includes(user.outletId)
        ? user.outletId
        : (mine.outlets[0]?.id ?? null);
    setOutlet(pick);
  }, [
    mine,
    user.id,
    user.roleName,
    user.region,
    user.outletId,
    current,
    isGlobal,
    viewScope.kind,
    viewScope.region,
  ]);

  const curOutlet = outlets.find((o: any) => o.id === current);
  const isRegionView = viewScope.kind === "region" && !!viewScope.region;
  const scopeLabel = curOutlet
    ? curOutlet.name
    : isRegionView
      ? `เขต${viewScope.region}`
      : "ทุกสาขา (เครือข่าย)";
  const applyScope = (
    next: { kind: ViewKind; outletId: string | null; region: string | null },
    title: string,
    description: string,
  ) => {
    setViewScope(next);
    toast.success(title, { description });
    if (user.roleName === "ACCOUNTANT") {
      const nextNav = navigation(
        user.roleName,
        user.permissions,
        false,
        next.kind,
      );
      if (
        pathname !== "/" &&
        pathname !== "/notifications" &&
        !nextNav.some((n) => pathname.startsWith(n.key) && n.key !== "/")
      ) {
        router.push("/");
      }
    }
  };

  const isActive = (key: string) =>
    key === "/" || key === "/executive"
      ? pathname === key
      : pathname.startsWith(key);

  const openNav = (item: { key: string; newTab?: boolean }) => {
    setOpen(false);
    if (item.newTab) {
      window.open(item.key, "_blank", "noopener,noreferrer");
      return;
    }
    router.push(item.key);
  };

  const dcs = outlets.filter((o: any) => o.type === "DISTRIBUTION_CENTER");
  const storesByRegion = outlets
    .filter((o: any) => o.type !== "DISTRIBUTION_CENTER")
    .reduce(
      (acc: Record<string, any[]>, o: any) => {
        const key = o.region?.trim() || "ไม่ระบุเขต";
        (acc[key] ??= []).push(o);
        return acc;
      },
      {} as Record<string, any[]>,
    );
  const regionNames = Object.keys(storesByRegion).sort((a, b) =>
    a.localeCompare(b, "th"),
  );

  const Sidebar = (
    <aside className="flex h-full w-[244px] max-w-[90vw] overflow-y-auto flex-col border-r border-border/50 bg-card">
      <div className="px-4 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Store className="h-4 w-4" />
          </span>
          <span className="text-[15px] font-semibold leading-snug">
            BranchFlow
          </span>
        </div>
        {isExecutive || isAdmin ? (
          <div className="mt-4 flex w-full items-center gap-2.5 rounded-lg border p-2">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-muted text-muted-foreground">
              <Globe className="h-3.5 w-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium leading-tight">
                {isAdmin ? "ทั้งระบบ (HQ)" : "ภาพรวมทั้งเครือข่าย"}
              </span>
              <span className="block truncate text-[11px] text-muted-foreground">
                {isAdmin ? "ผู้ดูแลระบบ" : "ระดับผู้บริหาร"}
              </span>
            </span>
            <CircleDot className="h-3.5 w-3.5 text-muted-foreground/60" />
          </div>
        ) : canSwitch ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="mt-4 flex w-full items-center gap-2.5 rounded-lg border p-2 text-left hover:bg-muted transition-colors">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-muted text-[11px] font-semibold">
                  {curOutlet?.type === "DISTRIBUTION_CENTER" ? (
                    <Warehouse className="h-3.5 w-3.5" />
                  ) : isRegionView ? (
                    <Globe className="h-3.5 w-3.5" />
                  ) : (
                    "DD"
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium leading-tight">
                    {scopeLabel}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {curOutlet
                      ? curOutlet.type === "DISTRIBUTION_CENTER"
                        ? "ศูนย์กระจายสินค้า · ต้นทุน/สต๊อก"
                        : curOutlet.region
                          ? `สาขา · เขต${curOutlet.region}`
                          : "สาขาขาย"
                      : isRegionView
                        ? "ภาพรวมรายเขต · รวมสาขาในเขต"
                        : "ภาพรวมทั้งระบบ · เลือกมุมมอง"}
                  </span>
                </span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="w-64 max-h-[75vh] overflow-y-auto"
            >
              <DropdownMenuLabel>เลือกมุมมองข้อมูล</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {isGlobal && (
                <>
                  <DropdownMenuItem
                    onClick={() =>
                      applyScope(
                        { kind: "all", outletId: null, region: null },
                        "ดูภาพรวมทั้งเครือข่าย",
                        "แสดงสรุปรวมทุกสาขาและคลังกลางแยกตามประเภท",
                      )
                    }
                  >
                    <Globe />
                    <span className="truncate">ทุกสาขา (เครือข่าย)</span>
                    {viewScope.kind === "all" && (
                      <span className="ml-auto text-xs text-muted-foreground">
                        ปัจจุบัน
                      </span>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              {dcs.length > 0 && (
                <>
                  <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground py-1">
                    ศูนย์กระจายสินค้า (DC)
                  </DropdownMenuLabel>
                  {dcs.map((o: any) => (
                    <DropdownMenuItem
                      key={o.id}
                      onClick={() =>
                        applyScope(
                          {
                            kind: "dc",
                            outletId: o.id,
                            region: o.region ?? null,
                          },
                          `เปลี่ยนเป็น “${o.name}” แล้ว`,
                          "แสดงข้อมูลมุมมองต้นทุนและสต๊อกคลังกลาง",
                        )
                      }
                    >
                      <Warehouse />
                      <span className="truncate">{o.name}</span>
                      {o.id === current && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          ปัจจุบัน
                        </span>
                      )}
                    </DropdownMenuItem>
                  ))}
                  {regionNames.length > 0 && <DropdownMenuSeparator />}
                </>
              )}
              {regionNames.map((region, idx) => (
                <div key={region}>
                  {idx > 0 && <DropdownMenuSeparator />}
                  <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground py-1">
                    เขต · {region}
                  </DropdownMenuLabel>
                  {(isGlobal || storesByRegion[region].length > 1) && (
                    <DropdownMenuItem
                      onClick={() =>
                        applyScope(
                          { kind: "region", outletId: null, region },
                          `ดูภาพรวมเขต “${region}”`,
                          `รวมข้อมูลทุกสาขาขายในเขต${region}`,
                        )
                      }
                    >
                      <Globe />
                      <span className="truncate font-medium">
                        ทั้งเขต{region}
                      </span>
                      {isRegionView && viewScope.region === region && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          ปัจจุบัน
                        </span>
                      )}
                    </DropdownMenuItem>
                  )}
                  {storesByRegion[region].map((o: any) => (
                    <DropdownMenuItem
                      key={o.id}
                      onClick={() =>
                        applyScope(
                          {
                            kind: "store",
                            outletId: o.id,
                            region: o.region ?? null,
                          },
                          `เปลี่ยนเป็น “${o.name}” แล้ว`,
                          "แดชบอร์ดและข้อมูลทุกหน้าจะแสดงตามสาขานี้",
                        )
                      }
                    >
                      <Store />
                      <span className="truncate">{o.name}</span>
                      {o.id === current && (
                        <span className="ml-auto text-xs text-muted-foreground">
                          ปัจจุบัน
                        </span>
                      )}
                    </DropdownMenuItem>
                  ))}
                </div>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="mt-4 flex w-full items-center gap-2.5 rounded-lg border p-2">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-muted text-[11px] font-semibold">
              DD
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium leading-tight">
                {curOutlet?.name ?? "BranchFlow"}
              </span>
              <span className="block truncate text-[11px] text-muted-foreground">
                สาขาของคุณ
              </span>
            </span>
            <CircleDot className="h-3.5 w-3.5 text-muted-foreground/60" />
          </div>
        )}
      </div>

      <nav className="min-h-24 flex-1 overflow-y-auto px-3 pb-2">
        {pinned.length > 0 && (
          <div className="mb-4">
            <p className="text-xs text-muted-foreground px-3">เมนูโปรด</p>
            {pinned.map((n) => (
              <button
                key={n.key}
                className="flex gap-2 items-center w-full p-2 text-sm hover:bg-accent rounded-lg"
                onClick={() => openNav(n)}
              >
                <Star className="w-4 h-4 text-primary" />
                <span className="flex-1 text-left">{n.label}</span>
                {n.newTab && (
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                )}
              </button>
            ))}
          </div>
        )}
        {sections.map((sec) => (
          <div key={sec} className="mb-3.5">
            <p className="px-3 pb-1 text-[11px] font-medium text-muted-foreground/75">
              {sec}
            </p>
            {items
              .filter((i) => i.section === sec)
              .map((i) => {
                const Icon = i.icon;
                const on = isActive(i.key);
                return (
                  <button
                    key={i.key}
                    onClick={() => openNav(i)}
                    className={`mb-0.5 flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-[13.5px] transition-colors ${on ? "bg-primary/10 font-medium text-primary" : "font-normal text-muted-foreground hover:bg-muted/80 hover:text-foreground"}`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="flex-1 text-left truncate">{i.label}</span>
                    {i.newTab && (
                      <ExternalLink className="h-3.5 w-3.5 opacity-60" />
                    )}
                    {i.key === "/notifications" && unreadCount > 0 && (
                      <Badge
                        variant="secondary"
                        className="h-5 px-1.5 text-[10px]"
                      >
                        {unreadCount}
                      </Badge>
                    )}
                  </button>
                );
              })}
          </div>
        ))}
      </nav>

      <div className="border-t p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2.5 rounded-lg p-1.5 hover:bg-muted transition-colors text-left">
              <Avatar className="h-8 w-8">
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">
                  {user.name}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {identity}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuLabel className="font-normal">
              <span className="block text-sm">{user.name}</span>
              <span className="block text-xs text-muted-foreground">
                {identity}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/notifications")}>
              <Bell /> การแจ้งเตือน
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setViewScope({ kind: "all", outletId: null, region: null });
                signOut({ callbackUrl: "/login" });
              }}
              className="text-destructive"
            >
              <LogOut /> ออกจากระบบ
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      {!collapsed && <div className="hidden lg:block">{Sidebar}</div>}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full">{Sidebar}</div>
        </div>
      )}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center gap-1 bg-background/80 px-2 backdrop-blur-md sm:gap-3 sm:px-5">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label="เปิดเมนู"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="hidden lg:flex shrink-0"
            aria-label={collapsed ? "แสดงแถบเมนู" : "ย่อแถบเมนู"}
            onClick={() => {
              collapse(!collapsed);
              localStorage.setItem(
                storage + ".collapsed",
                collapsed ? "0" : "1",
              );
            }}
          >
            <PanelLeft />
          </Button>
          <div className="min-w-0 text-xs text-muted-foreground">
            <div className="truncate">
              {currentPage?.section} /{" "}
              <span className="font-medium text-foreground">
                {currentPage?.label}
              </span>
            </div>
            {!isExecutive && (
              <button
                disabled={!canSwitch}
                className="block truncate max-w-full text-primary"
                onClick={() => {
                  if (window.innerWidth >= 1024) collapse(false);
                  else setOpen(true);
                }}
              >
                {curOutlet?.name ??
                  (isRegionView ? `เขต${viewScope.region}` : "ทุกสาขา")}
              </button>
            )}
          </div>
          <div className="ml-auto flex items-center gap-1 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              aria-label="ค้นหาเมนู"
              onClick={() => {
                setQuery("");
                search(true);
              }}
            >
              <Search />
              <kbd className="hidden rounded-md border border-border bg-muted/70 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground md:block">
                Ctrl K
              </kbd>
            </Button>
            <Dialog open={searching} onOpenChange={search}>
              <DialogContent>
                <DialogTitle>ค้นหาเมนู</DialogTitle>
                <Input
                  autoFocus
                  value={query}
                  placeholder="ชื่อเมนูหรือกลุ่มงาน"
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div className="max-h-[52vh] overflow-auto">
                  {items
                    .filter((n) =>
                      (n.section + n.label + n.key)
                        .toLowerCase()
                        .includes(query.trim().toLowerCase()),
                    )
                    .map((n) => (
                      <div key={n.key} className="flex items-center">
                        <button
                          className="flex-1 text-left p-2 hover:bg-accent rounded-lg"
                          onClick={() => {
                            search(false);
                            openNav(n);
                          }}
                        >
                          {n.label}
                        </button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={"รายการโปรด " + n.label}
                          aria-pressed={favorites.includes(n.key)}
                          onClick={() => {
                            const keys = favorites.includes(n.key)
                              ? favorites.filter((k) => k !== n.key)
                              : [...favorites, n.key];
                            favorite(keys);
                            localStorage.setItem(storage, JSON.stringify(keys));
                          }}
                        >
                          <Star
                            className={
                              favorites.includes(n.key)
                                ? "fill-primary text-primary"
                                : ""
                            }
                          />
                        </Button>
                      </div>
                    ))}
                </div>
              </DialogContent>
            </Dialog>
            <Button
              variant="ghost"
              size="icon"
              aria-label={"แจ้งเตือนที่ยังไม่อ่าน " + unreadCount}
              className="relative text-muted-foreground"
              onClick={() => router.push("/notifications")}
            >
              <Bell />
              {unreadCount > 0 && (
                <span className="absolute -right-0.5 top-0.5 min-w-4 rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground">
                  {unreadCount}
                </span>
              )}
            </Button>
            <ModeToggle />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1600px] p-4 sm:p-5 xl:p-6">
            {currentPage || pathname === "/" ? (
              children
            ) : (
              <p role="alert">ไม่มีสิทธิ์เข้าถึงหน้านี้</p>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
