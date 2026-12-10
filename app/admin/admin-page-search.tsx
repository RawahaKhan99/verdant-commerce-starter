"use client";

import { ArrowUpRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { searchablePages } from "./admin-destinations";

export default function AdminPageSearch() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const list = useRef<HTMLUListElement>(null);
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = searchablePages.filter(page => {
    const terms = (page.name + " " + page.keywords).toLowerCase();
    return words.every(word => terms.includes(word));
  });

  useEffect(() => {
    if (open && activeIndex >= 0) list.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  function dismiss() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      dismiss();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (matches.length) {
        const last = matches.length - 1;
        setActiveIndex(event.key === "ArrowDown"
          ? (activeIndex + 1) % matches.length
          : activeIndex <= 0 ? last : activeIndex - 1);
      }
    } else if (event.key === "Enter" && open && matches.length) {
      event.preventDefault();
      router.push(matches[Math.max(0, activeIndex)].href);
      dismiss();
      setQuery("");
    }
  }

  return (
    <div role="search" aria-label="Admin pages" className="relative min-w-0 max-w-md flex-1"
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) dismiss(); }}>
      <label htmlFor="admin-page-search" className="sr-only">Search admin pages</label>
      <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-leaf" />
      <input id="admin-page-search" type="text" role="combobox" aria-autocomplete="list"
        aria-expanded={open} aria-controls="admin-page-matches" autoComplete="off" maxLength={100}
        aria-activedescendant={open && activeIndex >= 0 ? `admin-match-${activeIndex}` : undefined}
        value={query} placeholder="Search admin pages" onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={event => { setQuery(event.target.value); setActiveIndex(-1); setOpen(true); }} onKeyDown={handleKey}
        className="w-full rounded-xl border border-[#dce6dd] bg-paper py-2.5 pl-10 pr-3 text-sm text-ink placeholder:text-[#56695c] focus:border-leaf focus:bg-white focus:outline-none focus:ring-2 focus:ring-mint" />
      <div hidden={!open} className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-[#dce6dd] bg-white shadow-soft">
        <ul id="admin-page-matches" ref={list} role="listbox" aria-label="Matching admin pages" className="max-h-[min(19rem,55dvh)] overflow-y-auto p-1">
          {matches.map(({ name, href, icon: Icon }, index) => (
            <li key={href} role="presentation">
              <Link id={`admin-match-${index}`} href={href} prefetch={false} role="option" tabIndex={-1}
                aria-selected={activeIndex === index} onMouseDown={event => event.preventDefault()}
                onNavigate={() => { dismiss(); setQuery(""); }}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-forest hover:bg-mint ${activeIndex === index ? "bg-mint" : ""}`}>
                <Icon size={16} aria-hidden="true" />{name}<ArrowUpRight size={14} aria-hidden="true" className="ml-auto" />
              </Link>
            </li>
          ))}
        </ul>
        {matches.length === 0 && <p role="status" className="px-4 pb-3 text-sm text-gray-600">No matching admin pages.</p>}
      </div>
    </div>
  );
}
