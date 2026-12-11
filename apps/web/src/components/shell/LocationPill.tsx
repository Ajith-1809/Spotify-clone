"use client";

import { useEffect, useRef, useState } from "react";
import { Globe } from "lucide-react";
import { useLocation } from "../../lib/location";
import { COUNTRIES } from "../../lib/regions";

export function LocationPill() {
  const { country, detect, setCountry } = useLocation();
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
      <button type="button" className="location-pill" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <Globe size={15} />
        <span>{country}</span>
      </button>

      {open && (
        <div className="menu-panel" style={{ width: 260 }}>
          <p className="menu-email" style={{ padding: "4px 8px 8px" }}>
            {detect ? "Detected from your browser" : "Chosen location"} — suggestions follow this country.
          </p>
          <div className="menu-scroll">
            {COUNTRIES.map((option) => (
              <button
                key={option.code}
                type="button"
                className="menu-item"
                data-active={option.code === country}
                onClick={() => {
                  setCountry(option.code);
                  setOpen(false);
                }}
              >
                <span className="menu-code">{option.code}</span>
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
