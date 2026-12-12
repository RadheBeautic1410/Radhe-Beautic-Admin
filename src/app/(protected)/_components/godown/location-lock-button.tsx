"use client";

import { Lock, Unlock } from "lucide-react";
import { Button } from "@/src/components/ui/button";

interface LocationLockButtonProps {
  locked: boolean;
  onToggle: () => void;
  disabled?: boolean;
  className?: string;
  /** Show the "stays the same after leaving the page" note under the button. */
  showNote?: boolean;
}

/** Lock / unlock a page's location choice (see useLocationLock). */
export const LocationLockButton = ({
  locked,
  onToggle,
  disabled,
  className = "",
  showNote = true,
}: LocationLockButtonProps) => (
  <div className={`flex flex-col gap-1 ${className}`}>
    <Button
      type="button"
      size="sm"
      variant={locked ? "default" : "outline"}
      className={locked ? "bg-blue-600 hover:bg-blue-700 text-white" : ""}
      onClick={onToggle}
      disabled={disabled}
    >
      {locked ? (
        <>
          <Lock className="mr-2 h-4 w-4" /> Locked - tap to unlock
        </>
      ) : (
        <>
          <Unlock className="mr-2 h-4 w-4" /> Lock location
        </>
      )}
    </Button>
    {locked && showNote && (
      <p className="text-[11px] font-medium text-blue-700">
        🔒 Locked for your login - stays the same when you come back to this page.
      </p>
    )}
  </div>
);
