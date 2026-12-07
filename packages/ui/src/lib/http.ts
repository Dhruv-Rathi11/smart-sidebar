import type { HttpPort } from '@slimbar/shared';

let activeHttpPort: HttpPort = {
  fetch: (url: string, init?: RequestInit) => globalThis.fetch(url, init),
};

export function setActiveHttpPort(port: HttpPort): void {
  activeHttpPort = port;
}

export function getActiveHttpPort(): HttpPort {
  return activeHttpPort;
}
