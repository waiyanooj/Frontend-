import Icon from '../ui/Icon';

export default function EmptyState({ icon, title, description, panel = false, children }) {
  return (
    <div className={panel ? 'panel empty-state' : 'empty-state'}>
      <Icon name={icon} size={24} />
      <div role="status">
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      {children}
    </div>
  );
}
