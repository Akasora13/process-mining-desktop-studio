/**
 * Token Simulation & Chronological Process Replay Engine.
 * Computes virtual simulation time, active in-flight case tokens,
 * normalized path progression p in [0, 1], and playback loop mechanics.
 */

import type { SimulationToken } from '../types/processMining';

export interface ActiveSimulationToken {
  token: SimulationToken;
  progress: number; // 0.0 (source) to 1.0 (target)
}

export interface SimulationBounds {
  minTime: number; // Unix seconds
  maxTime: number; // Unix seconds
  totalDuration: number; // Seconds
}

/**
 * Computes global chronological simulation window [minTime, maxTime]
 * from an array of simulation tokens.
 */
export function calculateSimulationBounds(tokens: SimulationToken[]): SimulationBounds {
  if (!tokens || tokens.length === 0) {
    const now = Math.floor(Date.now() / 1000);
    return { minTime: now, maxTime: now, totalDuration: 0 };
  }

  let minTime = Infinity;
  let maxTime = -Infinity;

  for (const t of tokens) {
    if (t.startTimestamp < minTime) minTime = t.startTimestamp;
    if (t.endTimestamp > maxTime) maxTime = t.endTimestamp;
  }

  if (!Number.isFinite(minTime) || !Number.isFinite(maxTime)) {
    const now = Math.floor(Date.now() / 1000);
    return { minTime: now, maxTime: now, totalDuration: 0 };
  }

  return {
    minTime,
    maxTime: Math.max(minTime, maxTime),
    totalDuration: Math.max(0, maxTime - minTime),
  };
}

/**
 * Computes the auto-calibrated base simulation rate (seconds/sec) so that
 * a 100% full replay through [minTime, maxTime] completes in targetFullReplaySec (~45 seconds) at 1x speed.
 */
export function calculateSimulationBaseRate(
  minTime: number,
  maxTime: number,
  targetFullReplaySec: number = 45.0
): number {
  if (!Number.isFinite(minTime) || !Number.isFinite(maxTime) || maxTime <= minTime) {
    return 1.0;
  }
  return (maxTime - minTime) / targetFullReplaySec;
}

/**
 * Advances virtual simulation time by delta seconds scaled by speed multiplier and base rate.
 * When autoCalibrate is true, base advancement rate is scaled so full replay takes ~45 seconds at 1x.
 * Handles auto-pausing at maxTime and infinite looping if enabled.
 */
export function advanceSimulationTime(
  currentTime: number,
  deltaSeconds: number,
  speed: number,
  minTime: number,
  maxTime: number,
  isLooping: boolean,
  autoCalibrate: boolean = false
): { nextTime: number; isFinished: boolean } {
  if (maxTime <= minTime) {
    return { nextTime: minTime, isFinished: true };
  }

  const baseRate = autoCalibrate ? calculateSimulationBaseRate(minTime, maxTime, 45.0) : 1.0;
  const advance = deltaSeconds * baseRate * speed;
  let nextTime = currentTime + advance;

  if (nextTime >= maxTime) {
    if (isLooping) {
      nextTime = minTime + ((nextTime - maxTime) % (maxTime - minTime));
      return { nextTime, isFinished: false };
    } else {
      return { nextTime: maxTime, isFinished: true };
    }
  }

  return { nextTime, isFinished: false };
}

/**
 * Identifies active in-flight tokens at virtual timestamp T_sim
 * and calculates their normalized progress p in [0.0, 1.0].
 */
export function getActiveTokensAtTime(
  tokens: SimulationToken[],
  currentTime: number
): ActiveSimulationToken[] {
  if (!tokens || tokens.length === 0) return [];

  const active: ActiveSimulationToken[] = [];

  for (const token of tokens) {
    if (currentTime >= token.startTimestamp && currentTime <= token.endTimestamp) {
      const duration = token.endTimestamp - token.startTimestamp;
      let progress = 0.5;
      if (duration > 0) {
        progress = (currentTime - token.startTimestamp) / duration;
      }
      active.push({
        token,
        progress: Math.max(0.0, Math.min(1.0, progress)),
      });
    }
  }

  return active;
}

/**
 * Formats a Unix timestamp (seconds) into human-readable YYYY-MM-DD HH:mm:ss string.
 */
export function formatSimulationTimestamp(unixSeconds: number): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) {
    return '—';
  }
  const date = new Date(unixSeconds * 1000);
  const pad = (n: number) => n.toString().padStart(2, '0');
  const year = date.getUTCFullYear();
  const month = pad(date.getUTCMonth() + 1);
  const day = pad(date.getUTCDate());
  const hours = pad(date.getUTCHours());
  const mins = pad(date.getUTCMinutes());
  const secs = pad(date.getUTCSeconds());
  return `${year}-${month}-${day} ${hours}:${mins}:${secs}`;
}
