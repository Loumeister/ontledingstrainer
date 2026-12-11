import { describe, it, expect } from 'vitest';
import { ROLES, ROLES_PER_LEVEL } from '../constants';
import { isRoleVisible, type RoleVisibilityContext } from './roleVisibility';

const base: RoleVisibilityContext = {
  sentence: { tokens: [] },
  selectedLevel: null,
  includeVV: false,
  focusVV: false,
  focusBijzin: false,
};
const visible = (ctx: Partial<RoleVisibilityContext>) =>
  ROLES.map(r => r.key as string).filter(k => isRoleVisible(k, { ...base, ...ctx }));

describe('isRoleVisible', () => {
  it('niveau Instap (0) toont alleen de rollen van ROLES_PER_LEVEL[0]', () => {
    expect(visible({ selectedLevel: 0 })).toEqual(
      ROLES.map(r => r.key as string).filter(k => (ROLES_PER_LEVEL[0] as string[]).includes(k)),
    );
    expect(isRoleVisible('wg', { ...base, selectedLevel: 0 })).toBe(false);
  });

  it('niveau Instap toont wel een rol die in de zin voorkomt', () => {
    const sentence = { tokens: [{ role: 'wg' }] } as RoleVisibilityContext['sentence'];
    expect(isRoleVisible('wg', { ...base, selectedLevel: 0, sentence })).toBe(true);
  });

  it('zonder gekozen niveau blijft alles zichtbaar', () => {
    expect(visible({ selectedLevel: null })).toHaveLength(ROLES.length);
  });

  it('hoger niveau toont de rollen van dat niveau', () => {
    expect(isRoleVisible('wg', { ...base, selectedLevel: 1 })).toBe(true);
    expect(isRoleVisible('vv', { ...base, selectedLevel: 1 })).toBe(false);
  });
});
