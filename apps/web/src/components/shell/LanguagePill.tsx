"use client";

import { useEffect, useRef, useState } from "react";
import { Languages } from "lucide-react";
import { useLocation } from "../../lib/location";
import { LANGUAGES } from "../../lib/regions";

/** The top bar's language picker. The choice drives search and the language shelves. */
export function LanguagePill() {
  const { language, setLanguage } = useLocation();
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="profile-wrap" ref={wrapper}>
      <button
        type="button"
        className="location-pill"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label="Language"
      >
        <Languages size={15} />
        <span>{language.split("-")[0]!.toUpperCase()}</span>
      </button>

      {open && (
        <div className="menu-panel" style={{ width: 240 }}>
          <p className="menu-email" style={{ padding: "4px 8px 8px" }}>
            Songs in this language fill the language shelves.
          </p>
          <div className="menu-scroll">
            {LANGUAGES.map((option) => (
              <button
                key={option.code}
                type="button"
                className="menu-item"
                data-active={option.code === language}
                onClick={() => {
                  setLanguage(option.code);
                  setOpen(false);
                }}
              >
                <span className="menu-code">{option.code.split("-")[0]!.toUpperCase()}</span>
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
