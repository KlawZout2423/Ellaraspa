import "server-only";

import { ProxyAgent, fetch as undiciFetch } from "undici";
import { hubtelProxyUrl } from "./payment.ts";

let proxy: { url: string; agent: ProxyAgent } | null = null;

function proxyAgent(): ProxyAgent | null {
  const url = hubtelProxyUrl();
  if (!url) return null;
  if (proxy?.url !== url) proxy = { url, agent: new ProxyAgent(url) };
  return proxy.agent;
}

/**
 * Hubtel's Status Check and refund APIs only answer whitelisted IPs, so those calls leave through
 * Fixie's static IPs. Without FIXIE_URL (local development) they go out directly.
 */
export async function hubtelFetch(url: string, init: RequestInit): Promise<Response> {
  const agent = proxyAgent();
  if (!agent) {
    console.warn("FIXIE_URL is not set: Hubtel call sent without the whitelisted IP");
    return fetch(url, init);
  }
  const proxied = await undiciFetch(url, {
    ...(init as Parameters<typeof undiciFetch>[1]),
    dispatcher: agent,
  });
  return proxied as unknown as Response;
}
