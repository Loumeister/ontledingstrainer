import { ROLES_PER_LEVEL } from '../constants';
import type { DifficultyLevel, RoleKey, Sentence } from '../types';

export interface RoleVisibilityContext {
  sentence: Pick<Sentence, 'tokens'> | null | undefined;
  selectedLevel: DifficultyLevel | null;
  includeVV: boolean;
  focusVV: boolean;
  focusBijzin: boolean;
  ladderActiveRoles?: RoleKey[] | null;
}

/** Whether a role shows in the toolbar. Level 0 (Instap) is a real level: only `null` means "no level". */
export function isRoleVisible(roleKey: string, ctx: RoleVisibilityContext): boolean {
  const { sentence, selectedLevel, includeVV, focusVV, focusBijzin, ladderActiveRoles } = ctx;
  // Ladder mode: hide roles not in the active stage (overrides all other visibility logic)
  if (ladderActiveRoles && !ladderActiveRoles.includes(roleKey as RoleKey)) return false;
  // Always show if the current sentence contains this role.
  // For 'wd', only match main role (t.role) — subRole 'wd' on PV is display-only and has no chunk to label.
  if (roleKey === 'wd') {
    if (sentence?.tokens.some(t => t.role === 'wd')) return true;
  } else if (sentence?.tokens.some(t => t.role === roleKey || t.subRole === roleKey)) return true;
  // No level selected → show everything (unless ladder is active, handled above)
  if (selectedLevel === null) return true;
  // Focus flag overrides
  if (roleKey === 'vv' && (focusVV || includeVV)) return true;
  if ((roleKey === 'bijzin' || roleKey === 'vw_neven' || roleKey === 'vw_onder') && focusBijzin) return true;
  // Level set membership
  return ROLES_PER_LEVEL[selectedLevel].includes(roleKey as RoleKey);
}
