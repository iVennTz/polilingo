/** El botón de la app. `primary` es la acción que hace avanzar la pantalla. */
export function Button({
  primary = false,
  className,
  ...props
}: React.ComponentProps<'button'> & { primary?: boolean }) {
  const classes = ['button', primary && 'button-primary', className].filter(Boolean).join(' ');
  return <button type="button" {...props} className={classes} />;
}
