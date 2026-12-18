/*
 * Settings, at the foot of the sidebar and at the right of a problem's bar: it opens the quick
 * panel, whose All settings goes to the Settings page (docs/architecture/ui.md, "The quick panel").
 */
import { SlidersHorizontal } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { SETTINGS } from "../addresses";
import { type Placement, QuickSettings } from "./QuickSettings";

export function SettingsButton({
  className,
  placement,
}: {
  className: string;
  placement: Placement;
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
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
        aria-current={pathname === SETTINGS ? "page" : undefined}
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
          placement={placement}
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
