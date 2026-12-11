"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LanguagePill } from "./LanguagePill";
import { LocationPill } from "./LocationPill";
import { api } from "../../lib/api";

export function TopBar({ initialQuery = "" }: { initialQuery?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initialQuery);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    setValue(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    const term = value.trim();
    if (term.length < 2) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    let cancelled = false;
    const handle = setTimeout(() => {
      api
        .suggestions(term)
        .then((data) => {
          if (cancelled) return;
          setSuggestions(data.suggestions ?? []);
        })
        .catch(() => {
          if (cancelled) return;
          setSuggestions([]);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [value]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const query = value.trim();
    setOpen(false);
    router.push(query ? `/search?q=${encodeURIComponent(query)}` : "/search");
  };

  const pick = (suggestion: string) => {
    setValue(suggestion);
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(suggestion)}`);
  };

  return (
    <header className="topbar">
      <button type="button" className="round-button" onClick={() => router.back()} aria-label="Go back">
        <ChevronLeft size={20} />
      </button>
      <button type="button" className="round-button" onClick={() => router.forward()} aria-label="Go forward">
        <ChevronRight size={20} />
      </button>

      <form className="search-pill" onSubmit={submit} ref={containerRef} style={{ position: "relative" }}>
        <Search size={18} color="var(--text-secondary)" />
        <input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            if (event.target.value.trim().length >= 2) setOpen(true);
          }}
          onFocus={() => suggestions.length && setOpen(true)}
          placeholder="What do you want to play?"
          aria-label="Search"
          autoComplete="off"
        />
        {open && suggestions.length > 0 && (
          <div
            style={{
              position: "absolute",
              top: "calc(100% + 6px)",
              left: 0,
              right: 0,
              background: "var(--bg-elevated, #1f1f2e)",
              border: "1px solid var(--border, #2a2a3a)",
              borderRadius: 12,
              padding: 6,
              zIndex: 50,
              maxHeight: 320,
              overflowY: "auto",
            }}
          >
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => pick(suggestion)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "8px 10px",
                  border: "none",
                  background: "transparent",
                  color: "var(--text-primary, #fff)",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
      </form>

      <div className="topbar-actions">
        <LanguagePill />
        <LocationPill />
      </div>
    </header>
  );
}
