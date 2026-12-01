/**
 * Time zones that keep Eastern time, US and Canada. The browser reports one of
 * these for most people near Syracuse; anything else (or nothing) sends a
 * /join request to the review queue. Travel and VPNs make this a rough
 * signal, so the reviewer weighs it against the "ties to Syracuse" answer.
 */
const EASTERN = new Set([
  "America/New_York",
  "America/Detroit",
  "America/Toronto",
  "America/Montreal",
  "America/Nipigon",
  "America/Thunder_Bay",
  "America/Iqaluit",
  "America/Indiana/Indianapolis",
  "America/Indiana/Marengo",
  "America/Indiana/Petersburg",
  "America/Indiana/Vevay",
  "America/Indiana/Vincennes",
  "America/Indiana/Winamac",
  "America/Indianapolis",
  "America/Fort_Wayne",
  "America/Kentucky/Louisville",
  "America/Kentucky/Monticello",
  "America/Louisville",
  "Canada/Eastern",
  "US/Eastern",
  "US/Michigan",
  "US/East-Indiana",
  "EST5EDT",
]);

export function isEasternTimeZone(tz: string | undefined | null): boolean {
  return !!tz && EASTERN.has(tz);
}
