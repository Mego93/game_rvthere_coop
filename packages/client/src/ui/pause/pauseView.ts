import type { LobbyMessage } from '@lodgy/shared';

export interface PauseState {
  // The world stands still: paused, or counting down.
  halted: boolean;
  secondsLeft: number | null;
}

// The lobby is not sent again each second, so the countdown is run here (times in s).
export function createPauseClock(): { set(lobby: LobbyMessage, now: number): void; state(now: number): PauseState } {
  let halted = false;
  let end: number | null = null;
  return {
    set(lobby, now) {
      halted = lobby.phase === 'playing' && lobby.paused === true;
      end = halted && lobby.resumeIn !== undefined ? now + lobby.resumeIn : null;
    },
    state: (now) => ({ halted, secondsLeft: end === null ? null : Math.max(1, Math.ceil(end - now - 1e-6)) }),
  };
}

export interface PauseView {
  title: string;
  note: string | null;
  // The admin's buttons: Resume while paused, Pause while the countdown runs.
  resume: boolean;
  again: boolean;
}

export function pauseView(lobby: LobbyMessage, playerId: string, state: PauseState): PauseView | null {
  if (!state.halted) return null;
  const isAdmin = lobby.adminId === playerId;
  if (state.secondsLeft !== null) return { title: `Resuming in ${state.secondsLeft}`, note: null, resume: false, again: isAdmin };
  const name = lobby.players.find((player) => player.playerId === lobby.adminId)?.name ?? 'the admin';
  return { title: `Paused by ${name}`, note: isAdmin ? null : `Waiting for ${name} to resume`, resume: isAdmin, again: false };
}
