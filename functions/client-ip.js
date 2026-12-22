const { isIPv6 } = require('node:net');

// Google's front end appends the address it received the connection from to X-Forwarded-For.
// Everything before that is whatever the caller sent, so only entries counted from the end can
// be trusted. Verified against staging after deploy; see [SEC-05].
const TRUSTED_HOPS = 1;

/**
 * The caller's IP for rate limiting. Reading the first X-Forwarded-For entry let a client
 * forge a fresh rate-limit bucket on every request with one header.
 */
const resolveClientIp = (headers, fallbackIp, trustedHops = TRUSTED_HOPS) => {
  const raw = headers?.['x-forwarded-for'];
  const header = Array.isArray(raw) ? raw.join(',') : raw;
  if (header) {
    const hops = header.split(',').map(h => h.trim()).filter(Boolean);
    if (hops.length > 0) return hops[Math.max(hops.length - trustedHops, 0)];
  }
  return fallbackIp || 'unknown';
};

/** The eight 16-bit groups of an IPv6 address, or null if it is not one. */
const ipv6Groups = (address) => {
  if (!isIPv6(address)) return null;
  let text = address.toLowerCase();
  const dotted = text.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const [a, b, c, d] = dotted[2].split('.').map(Number);
    text = `${dotted[1]}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = text.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const fill = text.includes('::') ? Array(8 - left.length - right.length).fill('0') : [];
  return [...left, ...fill, ...right].map((g) => parseInt(g, 16));
};

/**
 * The rate-limit bucket for a caller ([SEC-25]). An IPv6 subscriber normally holds a whole /64
 * and can send each request from a new address in it, so IPv6 callers share their /64's bucket.
 * An IPv4-mapped address counts as the IPv4 caller it is; anything else is returned unchanged.
 */
const rateLimitKey = (ip) => {
  const address = ip.replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const groups = ipv6Groups(address);
  if (!groups) return ip;
  if (groups.slice(0, 5).every((g) => g === 0) && groups[5] === 0xffff) {
    return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join('.');
  }
  return `${groups.slice(0, 4).map((g) => g.toString(16)).join(':')}::/64`;
};

module.exports = { TRUSTED_HOPS, resolveClientIp, rateLimitKey };
