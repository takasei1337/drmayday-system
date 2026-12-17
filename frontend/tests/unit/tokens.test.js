import { describe, it, expect } from 'vitest';
import { colors } from '../../src/core/design-system/tokens';

describe('core/design-system/tokens.js', () => {
  it('exposes DrMayDay brand navy #091F5B and 5 UAS7 semantic bands', () => {
    expect(colors.primary[600]).toBe('#091F5B');
    expect(colors.uas7Bands).toHaveLength(5);
    expect(colors.semantic.success.fg).toBe('#15803D');
    expect(colors.semantic.error.fg).toBe('#DC2626');
  });
});
