/** Surface card; clickable cards receive keyboard semantics automatically. */
export default function Card({
  className = '',
  onClick,
  keyboardInteractive = true,
  padding = 16,
  as = 'div',
  children,
  style,
  ...props
}) {
  const Tag = as;
  const isKeyboardInteractive = Boolean(onClick && keyboardInteractive);
  return (
    <Tag
      className={`fg-card ${className}`}
      onClick={onClick}
      onKeyDown={isKeyboardInteractive ? (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick(event);
        }
      } : undefined}
      role={isKeyboardInteractive ? 'button' : props.role}
      tabIndex={isKeyboardInteractive ? 0 : props.tabIndex}
      style={{
        padding,
        borderRadius: 16,
        border: '1px solid var(--color-border)',
        background: 'var(--color-surface)',
        color: 'var(--color-text)',
        boxShadow: 'var(--shadow-card)',
        cursor: onClick ? 'pointer' : undefined,
        ...style,
      }}
      {...props}
    >
      {children}
    </Tag>
  );
}
