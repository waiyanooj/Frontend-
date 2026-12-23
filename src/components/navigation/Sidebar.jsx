import Icon from '../ui/Icon';
import { getVisibleNavigation } from '../../config/navigation';
import { useAuth } from '../../features/auth/hooks/useAuth';
import LogoutButton from '../../features/auth/components/LogoutButton';

export default function Sidebar({ route, open, onClose }) {
  const { user } = useAuth();

  return (
    <>
      <div className={open ? 'sidebar-overlay visible' : 'sidebar-overlay'} onClick={onClose} />
      <aside className={open ? 'sidebar open' : 'sidebar'} aria-label="Main navigation">
        <a href="#/dashboard" className="brand" aria-label="IronPulse dashboard" onClick={onClose}>
          <span className="brand-mark"><Icon name="trainers" /></span>
          <span className="sidebar-brand-text">IRON<span>PULSE</span></span>
        </a>
        <div className="club">
          <span className="club-icon">IP</span>
          <div className="sidebar-detail">
            <strong>IronPulse Fitness</strong>
            <small>Yangon · Main branch</small>
          </div>
        </div>
        <nav aria-label="Workspace">
          {getVisibleNavigation(user.role).map(group => {
            const { items } = group;
            return (
              <div className="nav-group" key={group.label}>
                <div className="nav-label">{group.label}</div>
                {items.map(([id, label]) => (
                  <a
                    key={id}
                    className={route === id ? 'nav-item active' : 'nav-item'}
                    href={'#/' + id}
                    onClick={onClose}
                    aria-label={label}
                    aria-current={route === id ? 'page' : undefined}
                    title={label}
                  >
                    <Icon name={`nav-${id}`} />
                    <span>{label}</span>
                    {route === id && <i />}
                  </a>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span>
          <div className="sidebar-detail"><strong>{user.name}</strong><small>{user.role}</small></div>
          <LogoutButton compact />
        </div>
      </aside>
    </>
  );
}
