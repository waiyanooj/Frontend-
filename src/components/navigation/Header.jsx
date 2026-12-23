import Icon from "../ui/Icon";
import { useAuth } from "../../features/auth/hooks/useAuth";
import LogoutButton from "../../features/auth/components/LogoutButton";
export default function Header({ title, onMenu }) {
  const { user, demoMode } = useAuth();
  return (
    <header className="topbar">
      <div className="breadcrumb">
        <button
          className="icon-button mobile-only"
          onClick={onMenu}
          aria-label="Open navigation"
        >
          <Icon name="menu" />
        </button>
        <span>Workspace</span>
        <Icon name="chevron" size={14} />
        <strong>{title}</strong>
      </div>
      <div className="topbar-right">
        <span className="demo-pill">
          {demoMode ? "DEMO WORKSPACE" : "SECURE WORKSPACE"}
        </span>
        <span className="role-pill">
          <Icon name="shield" size={15} />
          {user.role}
        </span>
        <a
          className="icon-button"
          href="#/notifications"
          aria-label="Notifications"
        >
          <Icon name="notifications" />
        </a>
        <span className="avatar small">
          {user.name.slice(0, 2).toUpperCase()}
        </span>
        <LogoutButton />
      </div>
    </header>
  );
}
