import { useEffect, useRef, useState } from 'react';
import Icon from '../ui/Icon';
import { getVisibleNavigation } from '../../config/navigation';
import { useAuth } from '../../features/auth/hooks/useAuth';
import LogoutButton from '../../features/auth/components/LogoutButton';

function SidebarMenu({ role, current, drawerOpen, onClose }) {
  const [workspace, ...groups] = getVisibleNavigation(role);
  const activeGroup = groups.find(({ items }) => items.some(([id]) => id === current));
  const [expanded, setExpanded] = useState();
  const menu = useRef(null);

  useEffect(() => {
    const target = menu.current?.querySelector('.nav-submenu:not([hidden])');
    target?.scrollIntoView({ block: 'nearest' });
  }, [expanded, drawerOpen]);

  // Leave the icons in the same rows the next time the pointer enters.
  function handlePointerLeave(event) {
    if (event.pointerType === 'mouse' && !drawerOpen && !event.currentTarget.querySelector(':focus-visible')) {
      setExpanded(undefined);
    }
  }

  function link([id, label], nested = false) {
    const selected = current === id;
    return (
      <a
        key={id}
        className={selected ? 'nav-item active' : 'nav-item'}
        href={'#/' + id}
        aria-current={selected ? 'page' : undefined}
        aria-label={label}
        onClick={onClose}
      >
        {!nested && <Icon name={`nav-${id}`} size={20} />}
        <span>{label}</span>
      </a>
    );
  }

  if (!workspace) return null;

  return (
    <nav ref={menu} aria-label="Workspace" onPointerLeave={handlePointerLeave}>
      <div className="nav-group">
        <div className="nav-label">{workspace.label}</div>
        {workspace.items.map((item) => link(item))}
      </div>
      {groups.length > 0 && (
        <div className="nav-group">
          <div className="nav-label">Management</div>
          {groups.map(({ label, icon, items }) => {
            if (items.length === 1) return link(items[0]);
            const isActive = activeGroup?.label === label;
            const isOpen = expanded === undefined ? drawerOpen && isActive : expanded === label;
            const groupId = 'sidebar-' + icon;
            return (
              <div className="nav-section" key={label}>
                <button
                  type="button"
                  className={isActive ? 'nav-item nav-toggle current' : 'nav-item nav-toggle'}
                  aria-label={label}
                  aria-expanded={isOpen}
                  aria-controls={groupId}
                  onClick={() => setExpanded(isOpen ? null : label)}
                >
                  <Icon name={`nav-${icon}`} size={20} />
                  <span>{label}</span>
                  <Icon name="chevron" size={15} className="nav-chevron" />
                </button>
                <div className="nav-submenu" id={groupId} hidden={!isOpen}>
                  {items.map((item) => link(item, true))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </nav>
  );
}

export default function Sidebar({ route, open, onClose }) {
  const { user } = useAuth();
  const closeButton = useRef(null);
  const current = route === 'receipt' ? 'payments' : route;

  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    closeButton.current?.focus();
    return () => trigger?.focus();
  }, [open]);

  return (
    <>
      <div className={open ? 'sidebar-overlay visible' : 'sidebar-overlay'} onClick={onClose} />
      <aside
        className={open ? 'sidebar open' : 'sidebar'}
        aria-label="Main navigation"
        onKeyDown={(event) => { if (open && event.key === 'Escape') onClose(); }}
      >
        <div className="sidebar-heading">
          <a href="#/dashboard" className="brand" aria-label="IronPulse dashboard" onClick={onClose}>
            <span className="brand-mark"><Icon name="trainers" /></span>
            <span className="sidebar-brand-text">
              IRON<span>PULSE</span>
              <small>Yangon · Main branch</small>
            </span>
          </a>
          <button ref={closeButton} type="button" className="icon-button mobile-only" aria-label="Close navigation" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <SidebarMenu key={current} role={user.role} current={current} drawerOpen={open} onClose={onClose} />
        <div className="sidebar-bottom">
          <span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span>
          <div className="sidebar-detail"><strong>{user.name}</strong><small>{user.role}</small></div>
          <LogoutButton compact />
        </div>
      </aside>
    </>
  );
}
