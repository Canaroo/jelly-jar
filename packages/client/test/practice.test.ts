import { describe, expect, it } from 'vitest';
import { DRILLS, drillsFor } from '../src/ui/practice';

describe('Practice Jar drills', () => {
  it('a touchscreen gets all four; keys get the two that work without gestures', () => {
    expect(drillsFor(true).map((d) => d.title)).toEqual(['Slide and turn', 'The Drop button', 'Flick to drop', 'Hold to drop']);
    expect(drillsFor(false).map((d) => d.title)).toEqual(['Slide and turn', 'The Drop button']);
  });

  it('each drill plays with the controls it teaches, whatever the settings say', () => {
    const byTitle = Object.fromEntries(DRILLS.map((d) => [d.title, d.force]));
    expect(byTitle['Flick to drop']).toMatchObject({ flickDrop: true, holdDrop: false, buttons: false });
    expect(byTitle['Hold to drop']).toMatchObject({ flickDrop: false, holdDrop: true, buttons: false });
    // the button drill turns flick off, so only the button (or Space) counts as a drop
    expect(byTitle['The Drop button']).toMatchObject({ flickDrop: false, holdDrop: false });
  });

  it('every goal needs at least one and has a label', () => {
    for (const d of DRILLS) for (const g of d.goals) expect(g.need > 0 && g.label.length > 0).toBe(true);
  });
});
