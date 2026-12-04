/**
 * Email normalisation shared by the browser (draft key) and the server (uniqueness).
 * Two spellings of the same mailbox must map to the same key, otherwise "one
 * submission per email" is trivially bypassed:
 *   Jane.Doe+study@Gmail.com  ->  janedoe@gmail.com
 */
export function emailKey(raw: string): string {
  const value = raw.trim().toLowerCase();
  const at = value.lastIndexOf("@");
  if (at < 1) return value;
  let local = value.slice(0, at);
  let domain = value.slice(at + 1);
  const plus = local.indexOf("+");
  if (plus > 0) local = local.slice(0, plus);
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replaceAll(".", "");
  return `${local}@${domain}`;
}
