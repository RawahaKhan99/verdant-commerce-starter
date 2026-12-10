"use client";

import { Leaf, LogOut, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { adminSections } from "./admin-destinations";
import AdminPageSearch from "./admin-page-search";

type ShellProps = { children: ReactNode; adminName: string; signOutAction: () => Promise<void> };

function Sidebar({ pathname, signOutAction, dismiss }: Pick<ShellProps, "signOutAction"> & {
  pathname: string; dismiss?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-forest text-white">
      <div className="flex items-center justify-between gap-2 px-5 py-6">
        <Link href="/admin/dashboard" onNavigate={dismiss} prefetch={false} aria-label="Verdant Commerce dashboard"
          className="flex items-center gap-3 rounded focus-visible:outline-white">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/30 bg-white/10"><Leaf size={22} strokeWidth={1.6} aria-hidden="true" /></span>
          <span><span className="block font-[Georgia,serif] text-[27px] leading-none tracking-tight">Verdant</span>
            <span className="mt-1 block text-[10px] uppercase tracking-[0.2em] text-green-100">Commerce</span></span>
        </Link>
        {dismiss && <button type="button" onClick={dismiss} aria-label="Close navigation" autoFocus
          className="grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10 focus-visible:outline-white"><X size={20} aria-hidden="true" /></button>}
      </div>
      <nav aria-label="Admin navigation" className="mx-3 flex-1 space-y-1 overflow-y-auto border-t border-white/15 py-5">
        {adminSections.map(({ name, href, icon: Icon }) => {
          const current = pathname === href ? "page" : href !== "/admin/dashboard" && pathname.startsWith(href + "/") ? "location" : undefined;
          return (
            <Link key={href} href={href} prefetch={false} aria-current={current} onNavigate={dismiss}
              className={`flex items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-semibold focus-visible:outline focus-visible:outline-offset-[-2px] ${current ? "bg-mint text-forest" : "text-green-50 hover:bg-white/10"}`}>
              <Icon size={18} strokeWidth={1.7} aria-hidden="true" />{name}
            </Link>
          );
        })}
      </nav>
      <form action={signOutAction} className="mx-3 border-t border-white/15 py-4">
        <button type="submit" className="flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-sm font-medium hover:bg-white/10 focus-visible:outline-white">
          <LogOut size={18} aria-hidden="true" />Sign Out
        </button>
      </form>
    </div>
  );
}

export default function AdminShell({ children, adminName, signOutAction }: ShellProps) {
  const pathname = usePathname();
  const drawer = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const initials = adminName.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();

  useEffect(() => { drawer.current?.close(); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia("(min-width: 1024px)");
    const closeDrawer = () => drawer.current?.close();
    const closeOnDesktop = () => { if (desktop.matches) drawer.current?.close(); };
    desktop.addEventListener("change", closeOnDesktop);
    window.addEventListener("popstate", closeDrawer);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      window.removeEventListener("popstate", closeDrawer);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  return (
    <div className="min-h-screen bg-paper lg:flex print:block print:min-h-0 print:bg-white">
      <a href="#admin-content" className="skip-link print:hidden">Skip to page content</a>
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 lg:block xl:w-60 print:!hidden">
        <Sidebar pathname={pathname} signOutAction={signOutAction} />
      </aside>
      <dialog id="admin-drawer" ref={drawer} aria-label="Admin navigation menu"
        onClose={() => { setOpen(false); trigger.current?.focus({ preventScroll: true }); }}
        onClick={event => { if (event.target === event.currentTarget) drawer.current?.close(); }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[88vw] border-0 bg-forest p-0 backdrop:bg-black/45 print:hidden">
        <Sidebar pathname={pathname} signOutAction={signOutAction} dismiss={() => drawer.current?.close()} />
      </dialog>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-[#dfe7df] bg-white px-3 py-3 sm:gap-4 sm:px-6 lg:px-8 print:hidden">
          <button type="button" ref={trigger} aria-label="Open navigation" aria-haspopup="dialog" aria-expanded={open} aria-controls="admin-drawer"
            onClick={() => { drawer.current?.showModal(); setOpen(true); }}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-[#dce6dd] text-forest focus-visible:outline-forest lg:hidden">
            <Menu size={19} aria-hidden="true" />
          </button>
          <AdminPageSearch key={pathname} />
          <div className="ml-auto flex min-w-0 shrink-0 items-center gap-2.5 text-forest sm:max-w-[35%]">
            <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-mint text-xs font-bold">{initials}</span>
            <span className="sr-only sm:not-sr-only sm:min-w-0"><span className="block truncate text-sm font-semibold">{adminName}</span>
              <span className="block text-xs text-gray-600">Administrator</span></span>
          </div>
        </header>
        <div id="admin-content" tabIndex={-1} className="outline-none">{children}</div>
      </div>
    </div>
  );
}
