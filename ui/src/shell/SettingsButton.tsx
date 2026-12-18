/*
 * Settings, at the right of a problem's bar: it opens the quick panel, whose All settings goes to
 * the Settings page (docs/architecture/ui.md, "The quick panel"). The sidebar's Settings is a link
 * to the page itself (`Sidebar.tsx`).
 */
import { SlidersHorizontal } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { SETTINGS } from "../addresses";
import { QuickSettings } from "./QuickSettings";

export function SettingsButton({ className }: { className: string }) {
  const navigate = useNavigate();
  const button = useRef<HTMLButtonElement>(null);
  const [quick, setQuick] = useState(false);
  const closeQuick = useCallback(() => setQuick(false), []);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        data-settings-button
        aria-haspopup="dialog"
        aria-expanded={quick}
        aria-controls={quick ? "mc-quick-settings" : undefined}
        title="Settings"
        onClick={() => setQuick((open) => !open)}
      >
        <SlidersHorizontal aria-hidden="true" />
        <span className="mc-side-text">Settings</span>
      </button>
      {quick && button.current && (
        <QuickSettings
          anchor={button.current}
          onClose={closeQuick}
          onAll={() => {
            setQuick(false);
            void navigate(SETTINGS);
          }}
        />
      )}
    </>
  );
}
