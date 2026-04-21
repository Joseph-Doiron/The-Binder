// =============================================================================
// Shared card detail display helpers
// =============================================================================
// Extracted from MTGCardDetail, YGOCardDetail, and PokemonCardDetail to avoid
// copy-pasting identical formatting utilities across all three components.
//
// AI-assisted: extracted identical capitalize and Detail from three card detail components
// =============================================================================

/** Renders a single labelled detail row inside a card detail panel. */
export function Detail({ label, value }: { label: string; value: string }) {
  return (
    <p>
      <span className="font-medium text-foreground">{label}:</span>{' '}
      <span className="text-muted-foreground">{value}</span>
    </p>
  );
}

/** Capitalizes the first character of a string. */
export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
