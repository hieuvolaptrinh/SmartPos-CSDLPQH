function isLoopback(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

export function matchLocalServiceHost(serviceUrl: string) {
  if (typeof window === "undefined" || !isLoopback(window.location.hostname)) {
    return serviceUrl;
  }

  const url = new URL(serviceUrl, window.location.origin);
  if (!isLoopback(url.hostname) || url.hostname === window.location.hostname) {
    return serviceUrl;
  }

  // Use the page's loopback hostname so local session cookies remain same-site.
  url.hostname = window.location.hostname;
  return url.href.replace(/\/$/, "");
}

export const API_BASE_URL = matchLocalServiceHost(
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081",
).replace(/\/+$/, "").replace(/\/v1$/, "") + "/v1";
