"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { COUNTRIES, LANGUAGES } from "./regions";
import { countryLanguage } from "./playlists";
import { readText, writeText } from "./storage";

const STORAGE_KEY = "sc_country";
const LANGUAGE_KEY = "sc_language";

/** Time zones that map to one country, for browsers that hide the locale region. */
const ZONE_COUNTRY: Record<string, string> = {
  "Asia/Kolkata": "IN",
  "Asia/Calcutta": "IN",
  "Asia/Karachi": "PK",
  "Asia/Dhaka": "BD",
  "Asia/Colombo": "LK",
  "Asia/Kathmandu": "NP",
  "Asia/Tokyo": "JP",
  "Asia/Seoul": "KR",
  "Asia/Shanghai": "CN",
  "Asia/Taipei": "TW",
  "Asia/Hong_Kong": "HK",
  "Asia/Singapore": "SG",
  "Asia/Kuala_Lumpur": "MY",
  "Asia/Jakarta": "ID",
  "Asia/Bangkok": "TH",
  "Asia/Ho_Chi_Minh": "VN",
  "Asia/Manila": "PH",
  "Asia/Dubai": "AE",
  "Asia/Riyadh": "SA",
  "Asia/Jerusalem": "IL",
  "Europe/Istanbul": "TR",
  "Europe/London": "GB",
  "Europe/Berlin": "DE",
  "Europe/Paris": "FR",
  "Europe/Madrid": "ES",
  "Europe/Rome": "IT",
  "Europe/Lisbon": "PT",
  "Europe/Amsterdam": "NL",
  "Europe/Warsaw": "PL",
  "Europe/Stockholm": "SE",
  "Europe/Oslo": "NO",
  "Europe/Copenhagen": "DK",
  "Europe/Helsinki": "FI",
  "Europe/Moscow": "RU",
  "Europe/Kiev": "UA",
  "Europe/Kyiv": "UA",
  "Europe/Athens": "GR",
  "America/New_York": "US",
  "America/Chicago": "US",
  "America/Denver": "US",
  "America/Los_Angeles": "US",
  "America/Toronto": "CA",
  "America/Vancouver": "CA",
  "America/Mexico_City": "MX",
  "America/Sao_Paulo": "BR",
  "America/Bogota": "CO",
  "America/Argentina/Buenos_Aires": "AR",
  "America/Santiago": "CL",
  "America/Lima": "PE",
  "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU",
  "Pacific/Auckland": "NZ",
  "Africa/Lagos": "NG",
  "Africa/Nairobi": "KE",
  "Africa/Johannesburg": "ZA",
  "Africa/Cairo": "EG",
};

const KNOWN = new Set(COUNTRIES.map((country) => country.code));
const KNOWN_LANGUAGES = new Set(LANGUAGES.map((language) => language.code));

function fromLanguages(): string | null {
  const languages = typeof navigator === "undefined" ? [] : navigator.languages ?? [navigator.language];
  for (const language of languages) {
    const region = language.split("-")[1]?.toUpperCase();
    if (region && KNOWN.has(region)) return region;
  }
  return null;
}

function fromTimeZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && ZONE_COUNTRY[zone]) return ZONE_COUNTRY[zone];
    const city = zone?.split("/")[1];
    if (city) {
      const match = Object.entries(ZONE_COUNTRY).find(([key]) => key.endsWith(`/${city}`));
      if (match) return match[1];
    }
  } catch {
    // ignore: browsers without Intl support fall back to the default below
  }
  return null;
}

export function detectCountry(): string {
  return fromLanguages() ?? fromTimeZone() ?? "US";
}

interface LocationContextValue {
  country: string;
  /** Song language, chosen in the top bar. Starts as the country's main language. */
  language: string;
  detect: boolean;
  /** False until the stored or detected country has replaced the default. */
  ready: boolean;
  /** Also moves the language to the new country's main language. */
  setCountry: (code: string) => void;
  setLanguage: (code: string) => void;
}

const LocationContext = createContext<LocationContextValue | null>(null);

export function LocationProvider({ children }: { children: React.ReactNode }) {
  // Server render assumes the default; the browser corrects it on mount.
  const [country, setCountryState] = useState("US");
  const [language, setLanguageState] = useState("en");
  const [detected, setDetected] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = readText(STORAGE_KEY);
    const nextCountry = stored && KNOWN.has(stored) ? stored : detectCountry();
    setCountryState(nextCountry);
    if (stored && KNOWN.has(stored)) setDetected(false);

    // A stored language wins over the country default, so a chosen language
    // survives a reload.
    const storedLanguage = readText(LANGUAGE_KEY);
    setLanguageState(
      storedLanguage && KNOWN_LANGUAGES.has(storedLanguage)
        ? storedLanguage
        : countryLanguage(nextCountry),
    );
    setReady(true);
  }, []);

  const setCountry = useCallback((code: string) => {
    setCountryState(code);
    setDetected(false);
    writeText(STORAGE_KEY, code);
    // Music of a new country comes in its own language until the user says otherwise.
    const nextLanguage = countryLanguage(code);
    setLanguageState(nextLanguage);
    writeText(LANGUAGE_KEY, nextLanguage);
  }, []);

  const setLanguage = useCallback((code: string) => {
    setLanguageState(code);
    writeText(LANGUAGE_KEY, code);
  }, []);

  const value = useMemo(
    () => ({ country, language, detect: detected, ready, setCountry, setLanguage }),
    [country, language, detected, ready, setCountry, setLanguage],
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
}

export function useLocation(): LocationContextValue {
  const context = useContext(LocationContext);
  if (!context) throw new Error("useLocation must be used inside LocationProvider");
  return context;
}
