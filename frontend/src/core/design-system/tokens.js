/**
 * DR. MAYDAY DESIGN SYSTEM — FRONTEND BRIDGE
 * Re-exports directly from the single source of truth at /design-system/tokens.json
 */
import tokens from '../../../../../design-system/tokens.json' with { type: 'json' };

export const {
  colors,
  spacing,
  space,
  typography,
  radii,
  shadows,
  layout,
  control,
  rhythm,
} = tokens;

export default tokens;
