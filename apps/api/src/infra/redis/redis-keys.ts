export const RANKING_KEY = 'ranking:now';
export const ACTIVE_GAMES_KEY = 'games:active';
export const COUNTER_LOCK_KEY = 'job:count:lock';

export const playersKey = (gameId: string): string => `players:${gameId}`;
