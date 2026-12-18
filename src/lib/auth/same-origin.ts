import "server-only";

/**
 * Whether a state-changing request comes from our own pages. Browsers set both headers
 * themselves, so another site can't forge them; a request with neither is refused.
 */
export function isSameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  const ownUrl = process.env.AUTH_URL;
  return origin !== null && ownUrl !== undefined && origin === new URL(ownUrl).origin;
}
