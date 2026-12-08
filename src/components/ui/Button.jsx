export default function Button({
  children,
  variant = 'secondary',
  fullWidth = false,
  type = 'button',
  className = '',
  ...props
}) {
  const classes = [
    'button',
    variant,
    fullWidth ? 'full' : '',
    className
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={classes} {...props}>
      {children}
    </button>
  );
}