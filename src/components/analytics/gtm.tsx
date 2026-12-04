import Script from "next/script";

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || "GTM-TLWLWDWL";

/**
 * Google Tag Manager, for the PARTICIPANT pages only (rendered from the participant layout),
 * so the admin console, which shows names and emails, never talks to Google.
 * Define tags/triggers in the GTM container; custom events arrive on window.dataLayer.
 */
export function GoogleTagManager() {
  if (!/^GTM-[A-Z0-9]+$/.test(GTM_ID)) return null;
  return (
    <>
      <Script id="gtm-init" strategy="afterInteractive">{`window.dataLayer=window.dataLayer||[];window.gtag=window.gtag||function(){window.dataLayer.push(arguments)};window.dataLayer.push({"gtm.start":new Date().getTime(),event:"gtm.js"});`}</Script>
      <Script id="gtm-src" strategy="afterInteractive" src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`} />
    </>
  );
}
