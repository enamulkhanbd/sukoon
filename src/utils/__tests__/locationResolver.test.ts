import { describe, expect, it } from 'vitest';
import {
  findNearestPlaceNameBn,
  isGenericLocationName,
} from '../locationResolver';

describe('locationResolver offline nearest-place lookup', () => {
  it('detects generic location labels', () => {
    expect(isGenericLocationName('')).toBe(true);
    expect(isGenericLocationName(undefined)).toBe(true);
    expect(isGenericLocationName('বর্তমান অবস্থান')).toBe(true);
    expect(isGenericLocationName('ঢাকা')).toBe(false);
  });

  it('resolves Dhaka and Sylhet coordinates offline', () => {
    expect(findNearestPlaceNameBn(23.815, 90.37)).toBe('ঢাকা');
    expect(findNearestPlaceNameBn(24.895, 91.87)).toBe('সিলেট');
  });

  it('resolves Chattogram and Coxs Bazar coordinates offline', () => {
    expect(findNearestPlaceNameBn(22.36, 91.78)).toBe('চট্টগ্রাম');
    expect(findNearestPlaceNameBn(21.43, 92.01)).toBe('কক্সবাজার');
  });

  it('falls back to generic label for mid-ocean coordinates', () => {
    expect(findNearestPlaceNameBn(0, 0)).toBe('বর্তমান অবস্থান');
  });
});
