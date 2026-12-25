import { winsNeeded, type RoomState } from '@jelly/protocol';

/** What the versus round and match cards say about who's winning (4.1+). No DOM here, so it can be tested. */

export interface Standing {
  id: string;
  name: string;
  me: boolean;
  wins: number;
  /** Round wins still needed to take the match. */
  needs: number;
  /** Ahead of everyone (a shared lead has no leader), or the match's winner. */
  leader: boolean;
}

/** Everyone, most wins first; level players keep their room order. */
export function standings(room: RoomState, myId: string): Standing[] {
  const need = winsNeeded(room.settings.bestOf);
  const top = Math.max(0, ...room.players.map((p) => p.wins));
  const alone = top > 0 && room.players.filter((p) => p.wins === top).length === 1;
  const over = room.phase === 'matchOver' && room.matchWinner !== undefined;
  return room.players
    .map((p) => ({
      id: p.id,
      name: p.name,
      me: p.id === myId,
      wins: p.wins,
      needs: Math.max(0, need - p.wins),
      leader: over ? p.id === room.matchWinner : alone && p.wins === top,
    }))
    .sort((a, b) => (over ? Number(b.leader) - Number(a.leader) : 0) || b.wins - a.wins);
}

/** The room as it stood before this round's win was counted, so the card can add the point in front of everyone. */
export function beforeWin(room: RoomState): RoomState {
  const { matchWinner: _, ...rest } = room;
  return {
    ...rest,
    phase: 'roundOver',
    players: room.players.map((p) => (p.id === room.roundWinner ? { ...p, wins: Math.max(0, p.wins - 1) } : p)),
  };
}

export function needsText(s: Standing, over = false): string {
  if (over && s.leader) return 'Wins the match!'; // also when the others left before the last win
  const n = `win${s.needs === 1 ? '' : 's'}`;
  return s.needs === 0 ? 'Wins the match!' : over ? `${s.needs} ${n} short` : `Needs ${s.needs} more ${n}`;
}

const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** The one line that sums it up. `hot`: someone can win the match in the next round. */
export function headline(room: RoomState, myId: string): { text: string; hot: boolean } {
  const rows = standings(room, myId);
  const who = (s: Standing) => (s.me ? 'you' : s.name);
  const point = rows.filter((s) => s.needs === 1);
  if (point.length) return { text: `Match point: ${list(point.map(who))}!`, hot: true };
  const lead = rows.find((s) => s.leader);
  if (lead) {
    const score = rows.length === 2 ? `${rows[0].wins}–${rows[1].wins}` : `with ${lead.wins} win${lead.wins === 1 ? '' : 's'}`;
    return { text: `${lead.me ? 'You lead' : `${lead.name} leads`} ${score}`, hot: false };
  }
  const top = rows.filter((s) => s.wins === rows[0]?.wins);
  if (!rows.length || top[0].wins === 0) return { text: 'Nobody has a win yet', hot: false };
  const names = list(top.map(who));
  return { text: rows.length === 2 ? `Tied ${top[0].wins}–${top[0].wins}` : `${names[0].toUpperCase()}${names.slice(1)} share the lead`, hot: false };
}
