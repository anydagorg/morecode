import type { ReactNode } from "react";
import { Link } from "react-router";
import { settingsAt } from "../screens/Settings";
import type { AdvancedPart } from "../screens/settings/Advanced";

/** A link to the Settings page, with Advanced open at `section`. */
export function SettingsLink({
  section,
  children,
}: {
  section: AdvancedPart;
  children: ReactNode;
}) {
  return <Link to={settingsAt(section)}>{children}</Link>;
}
