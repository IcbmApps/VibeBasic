// Away from home (Get Started with AI): a server on the home network is often also reachable over Tailscale. Two presets with
// the same model let serverFallback.ts switch to the Tailscale one by itself when the home address cannot be reached.
import { MAX_PRESET_NAME, presetFrom } from './settings';
import type { LanServer } from './lanTypes';
import type { AiPreset, AiSettings } from './types';

const octets = (host: string): number[] | undefined => {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  return m ? m.slice(1).map(Number) : undefined;
};

/** An IPv4 address in Tailscale's range, 100.64.0.0/10. */
export function isTailscaleHost(host: string): boolean {
  const o = octets(host);
  return !!o && o[0] === 100 && o[1] >= 64 && o[1] <= 127;
}

/** A private home-network IPv4 address (10/8, 172.16/12, 192.168/16): not this computer and not Tailscale. */
export function isLanHost(host: string): boolean {
  const o = octets(host);
  return !!o && (o[0] === 10 || (o[0] === 172 && o[1] >= 16 && o[1] <= 31) || (o[0] === 192 && o[1] === 168));
}

/** The host of a base URL ('' when it is not a URL). */
export function hostOf(baseUrl: string): string {
  try { return new URL(baseUrl).hostname; } catch { return ''; }
}

/** A server on a Tailscale address, on `port`, that lists `model` (case ignored). */
export function findTwin(servers: readonly LanServer[], port: number, model: string): LanServer | undefined {
  const m = model.toLowerCase();
  return servers.find(s => isTailscaleHost(s.host) && s.port === port && s.models.some(x => x.toLowerCase() === m));
}

/** "<model> (home)" for `home` and "<model> (Tailscale)" for the same settings at `twinBaseUrl`. */
export function twinPresets(home: AiSettings, twinBaseUrl: string): AiPreset[] {
  const name = (where: string) => `${home.model.trim()} (${where})`.slice(-MAX_PRESET_NAME);
  return [presetFrom(name('home'), home), presetFrom(name('Tailscale'), { ...home, baseUrl: twinBaseUrl })];
}
