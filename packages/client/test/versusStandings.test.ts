import { describe, expect, it } from 'vitest';
import type { RoomState } from '@jelly/protocol';
import { beforeWin, headline, needsText, standings } from '../src/ui/versusStandings';

const room = (wins: number[], bestOf: 3 | 5 | 7 = 5, over: Partial<RoomState> = {}): RoomState => ({
  code: 'ABCD',
  phase: 'roundOver',
  settings: { bestOf, level: 0, speed: 'med', maxPlayers: 4 },
  round: 1,
  players: wins.map((w, i) => ({ id: `p${i}`, name: ['Ana', 'Ben', 'Cy', 'Dee'][i], level: 0, speed: 'med', ready: false, wins: w, host: i === 0, connected: true, out: false })),
  ...over,
});

describe('versus standings (4.1)', () => {
  it('orders by wins, level players in room order, and says what each still needs', () => {
    const s = standings(room([0, 2, 1, 0]), 'p2');
    expect(s.map((x) => x.name)).toEqual(['Ben', 'Cy', 'Ana', 'Dee']);
    expect(s.map((x) => needsText(x))).toEqual(['Needs 1 more win', 'Needs 2 more wins', 'Needs 3 more wins', 'Needs 3 more wins']);
    expect(s.map((x) => x.leader)).toEqual([true, false, false, false]);
    expect(s[1].me).toBe(true);
  });

  it('crowns nobody when the lead is shared or nobody has won', () => {
    expect(standings(room([1, 1]), 'p0').some((x) => x.leader)).toBe(false);
    expect(standings(room([0, 0]), 'p0').some((x) => x.leader)).toBe(false);
  });

  it('a match won because the others left still crowns the winner', () => {
    const s = standings(room([0, 1], 5, { phase: 'matchOver', matchWinner: 'p0', roundReason: 'forfeit' }), 'p0');
    expect(s.map((x) => [x.name, x.leader])).toEqual([['Ana', true], ['Ben', false]]);
    expect(s.map((x) => needsText(x, true))).toEqual(['Wins the match!', '2 wins short']);
  });

  it('beforeWin takes back only the last point', () => {
    const r = room([2, 1], 3, { phase: 'matchOver', matchWinner: 'p0', roundWinner: 'p0' });
    expect(beforeWin(r).players.map((p) => p.wins)).toEqual([1, 1]);
    expect(beforeWin(r).matchWinner).toBeUndefined();
    expect(r.players[0].wins).toBe(2);
  });

  it('sums it up in one line', () => {
    const line = (w: number[], me = 'p0', bo: 3 | 5 | 7 = 5) => headline(room(w, bo), me);
    expect(line([1, 0])).toEqual({ text: 'You lead 1–0', hot: false });
    expect(line([1, 0], 'p1').text).toBe('Ana leads 1–0');
    expect(line([1, 1]).text).toBe('Tied 1–1');
    expect(line([2, 1])).toEqual({ text: 'Match point: you!', hot: true });
    expect(line([2, 2, 0], 'p2').text).toBe('Match point: Ana and Ben!');
    expect(line([0, 1, 0]).text).toBe('Ben leads with 1 win');
    expect(line([1, 1, 0]).text).toBe('You and Ben share the lead');
    expect(line([0, 0]).text).toBe('Nobody has a win yet');
  });
});
