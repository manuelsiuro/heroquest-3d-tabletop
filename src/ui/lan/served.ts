// Whether this page came from a table's host (server/web.ts marks it), not from the website.
export const servedByHost = (): boolean => document.querySelector('meta[name="ashen-host"]') !== null || (import.meta.env.DEV && new URLSearchParams(location.search).has('lan'));
