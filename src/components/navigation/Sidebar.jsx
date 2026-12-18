import Icon from '../ui/Icon';
import { getVisibleNavigation } from '../../config/navigation';
import { useAuth } from '../../features/auth/hooks/useAuth';
import LogoutButton from '../../features/auth/components/LogoutButton';

export default function Sidebar({ route, open, onClose }) {
  const { user } = useAuth();
  const displayName = String(user?.name || 'User').trim() || 'User';
  const initials = displayName.slice(0, 2).toUpperCase();
  const roleLabel = user?.role || 'Member';
  const navGroups = getVisibleNavigation(user?.role);

  return (
    <>
      <div
        className={open ? 'sidebar-overlay visible' : 'sidebar-overlay'}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={open ? 'sidebar open' : 'sidebar'}
        aria-label="Main navigation"
      >
        <a
          href="#/dashboard"
          className="brand"
          aria-label="IronPulse dashboard"
          onClick={onClose}
        >
          <span className="brand-mark">
            <Icon name="trainers" />
          </span>
          <span className="sidebar-brand-text">
            IRON<span>PULSE</span>
          </span>
        </a>

        <div className="club">
          <span className="club-icon" aria-hidden="true">
            IP
          </span>
          <div className="sidebar-detail">
            <strong>IronPulse Fitness</strong>
            <small>Yangon · Main branch</small>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Workspace">
          {navGroups.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-label">{group.label}</div>
              <div className="nav-group-items">
                {group.items.map(([id, label]) => {
                  const isActive = route === id;
                  return (
                    <a
                      key={id}
                      className={isActive ? 'nav-item active' : 'nav-item'}
                      href={`#/${id}`}
                      onClick={onClose}
                      aria-label={label}
                      aria-current={isActive ? 'page' : undefined}
                      title={label}
                    >
                      <span className="nav-item__icon" aria-hidden="true">
                        <Icon name={id} />
                      </span>
                      <span className="nav-item__label">{label}</span>
                      {isActive && (
                        <span className="nav-indicator" aria-hidden="true" />
                      )}
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <span className="avatar" aria-hidden="true">
            {initials}
          </span>
          <div className="sidebar-detail">
            <strong>{displayName}</strong>
            <small>{roleLabel}</small>
          </div>
          <LogoutButton compact />
        </div>
      </aside>
    </>
  );
}