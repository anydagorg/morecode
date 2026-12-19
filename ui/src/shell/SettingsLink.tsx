import type { ReactNode } from "react";
import { Link } from "react-router";
import { type SettingsPart, settingsAt } from "../screens/Settings";

/** A link to the Settings page at `section`: a part of Advanced, open, or the Hide topics switch. */
export function SettingsLink({
  section,
  children,
}: {
  section: SettingsPart;
  children: ReactNode;
}) {
  return <Link to={settingsAt(section)}>{children}</Link>;
}
