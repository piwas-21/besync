import { IsOver18Constraint } from './create-profile.validators';

describe('IsOver18Constraint', () => {
  const constraint = new IsOver18Constraint();
  const yearsAgo = (years: number, dayOffset = 0): string => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - years);
    d.setDate(d.getDate() + dayOffset);
    return d.toISOString().slice(0, 10);
  };

  it('accepts someone who turned 18 today', () => {
    expect(constraint.validate(yearsAgo(18))).toBe(true);
  });

  it('rejects someone who turns 18 tomorrow', () => {
    expect(constraint.validate(yearsAgo(18, 2))).toBe(false);
  });

  it('rejects an empty value', () => {
    expect(constraint.validate('')).toBe(false);
  });

  it('explains the rule', () => {
    expect(constraint.defaultMessage()).toContain('18');
  });
});
