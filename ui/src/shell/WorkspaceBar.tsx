/*
 * A problem's own bar, in place of the sidebar (docs/design/mvp.md, "Solve"): the brand, "‹
 * Problems", which goes up to where the problem was opened from (`practiceTab.ts`), and at the right
 * Settings and the update button. The rest of the design's bar comes with the workspace's issue.
 */
import { ChevronLeft } from "lucide-react";
import { Link } from "react-router";
import { usePracticeTab } from "./practiceTab";
import { SettingsButton } from "./SettingsButton";
import { Brand } from "./Sidebar";
import { UpdateButton } from "./UpdateButton";
import "./Sidebar.css";

export function WorkspaceBar() {
  const problems = usePracticeTab();
  return (
    <header className="mc-app-bar">
      <Brand />
      <nav className="mc-app-bar-nav" aria-label="Main">
        <Link
          to={problems.to}
          className="mc-app-bar-up"
          title={problems.title ?? "Problems"}
          onClick={problems.onPress}
        >
          <ChevronLeft aria-hidden="true" />
          Problems
        </Link>
      </nav>
      <div className="mc-app-bar-end">
        <SettingsButton className="mc-app-bar-settings" placement="below" />
        <UpdateButton />
      </div>
    </header>
  );
}
