"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { TableCell } from "@/src/components/ui/table";

/** Hidden until the eye is clicked. Wrap in PermissionGate "staff.resetPassword". */
export const PasswordCell = ({ password }: { password: string | null }) => {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <TableCell className="text-center">
      <div className="flex items-center justify-center gap-2">
        <span className="font-mono text-sm">
          {password ? (showPassword ? password : "••••••") : "-"}
        </span>
        {password && (
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="text-gray-500 hover:text-gray-800"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        )}
      </div>
    </TableCell>
  );
};
