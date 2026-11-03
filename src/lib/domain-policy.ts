import { parse } from "tldts";

const ASCII_HOSTNAME =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Accept an ICANN registrable root, including multi-label suffixes such as com.br. */
export function normalizeRootDomain(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const value = input.trim().toLowerCase().replace(/\.$/, "");
  // Do not let URL parsing silently discard ports, paths, credentials or whitespace.
  if (
    !value ||
    value.length > 253 ||
    [...value].some(
      (character) => character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127,
    ) ||
    /[\s/:?#@\\%]/.test(value)
  )
    return null;
  let hostname: string;
  try {
    hostname = new URL(`https://${value}`).hostname;
  } catch {
    return null;
  }
  if (!ASCII_HOSTNAME.test(hostname)) return null;
  const result = parse(hostname, { allowPrivateDomains: false, validateHostname: true });
  return result.isIcann === true && !result.isIp && result.domain === hostname && !result.subdomain
    ? hostname
    : null;
}
