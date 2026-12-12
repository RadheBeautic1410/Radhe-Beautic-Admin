"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/src/hooks/use-current-user";
import { StockLocation, isStockLocation } from "@/src/lib/godown";

/**
 * A user's locked location choice on one page, kept in this browser so it
 * survives leaving the page. Stops a scan/move/sale going to the page's
 * default location after the user comes back and forgets to re-select.
 *
 * Stored under `location-lock:<page>:<userId>`, so each login has its own lock.
 */
export function useLocationLock<T>(page: string, validate: (raw: unknown) => T | null) {
  const user = useCurrentUser();
  const key = user?.id ? `location-lock:${page}:${user.id}` : null;
  const [value, setValue] = useState<T | null>(null);
  const validateRef = useRef(validate);
  validateRef.current = validate;

  useEffect(() => {
    if (!key) {
      setValue(null);
      return;
    }
    try {
      setValue(validateRef.current(JSON.parse(localStorage.getItem(key) || "null")));
    } catch {
      setValue(null);
    }
  }, [key]);

  const lock = useCallback(
    (next: T, label?: string) => {
      if (!key) return;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {}
      setValue(next);
      if (label) toast.success(`Locked: ${label}`);
    },
    [key]
  );

  const unlock = useCallback(
    (silent?: boolean) => {
      if (key) {
        try {
          localStorage.removeItem(key);
        } catch {}
      }
      setValue(null);
      if (!silent) toast.success("Unlocked - you can change the location now");
    },
    [key]
  );

  return {
    /** The locked value, or null when not locked. */
    value,
    isLocked: value !== null,
    /** False until the session has loaded (no user id to save the lock under). */
    canLock: !!key,
    lock,
    unlock,
  };
}

/** Validator for a lock that holds a single stock location. */
export const asStockLocation = (raw: unknown): StockLocation | null =>
  isStockLocation(raw as any) ? (raw as StockLocation) : null;
