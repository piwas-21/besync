import {
  ACTION_BOTTOM,
  ACTION_CLEARANCE,
  ACTION_FADE,
  ACTION_SIZE,
  ACTION_ZONE,
  HERO_HEIGHT_RATIO,
  heroHeightFor,
} from '../layout';

describe('discover layout', () => {
  it('the scroll content clears the buttons, the fade and a 20pt gutter', () => {
    expect(ACTION_ZONE).toBe(ACTION_BOTTOM + ACTION_SIZE + ACTION_FADE);
    expect(ACTION_CLEARANCE).toBe(ACTION_ZONE + 20);
  });

  it('keeps the usual share of the screen without buttons or before the viewport is measured', () => {
    expect(heroHeightFor(844, 600, false)).toBe(Math.round(844 * HERO_HEIGHT_RATIO));
    expect(heroHeightFor(844, null, true)).toBe(Math.round(844 * HERO_HEIGHT_RATIO));
  });

  it.each([
    [844, 634],
    [780, 590],
    [667, 480],
    [932, 760],
  ])('on a %i pt screen with a %i pt story area, the hero ends above the fade (name never under the buttons)', (screenHeight, viewport) => {
    const hero = heroHeightFor(screenHeight, viewport, true);
    expect(hero).toBeLessThanOrEqual(viewport - ACTION_ZONE);
    expect(hero).toBeLessThanOrEqual(Math.round(screenHeight * HERO_HEIGHT_RATIO));
  });
});
