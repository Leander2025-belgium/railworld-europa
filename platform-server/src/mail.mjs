// E-mail: SMTP (nodemailer) in productie, of 'file' (elk bericht als .json in MAIL_DIR) voor ontwikkeling en tests.
// Teksten in NL/EN/FR/DE. Links gaan naar de configureerbare PUBLIC_URL.
import fs from 'node:fs'; import path from 'node:path';
import nodemailer from 'nodemailer';

const T = {
  verify: {
    nl: ['Bevestig je e-mailadres voor RailWorld Europe', 'Hallo {name},\n\nBevestig je e-mailadres via deze link (24 uur geldig):\n{link}\n\nHeb je geen account aangemaakt? Dan kun je deze e-mail negeren.\n\nRailWorld Europe'],
    en: ['Confirm your e-mail address for RailWorld Europe', 'Hello {name},\n\nPlease confirm your e-mail address with this link (valid for 24 hours):\n{link}\n\nDid not create an account? You can ignore this e-mail.\n\nRailWorld Europe'],
    fr: ['Confirmez votre adresse e-mail pour RailWorld Europe', 'Bonjour {name},\n\nConfirmez votre adresse e-mail avec ce lien (valable 24 heures) :\n{link}\n\nVous n’avez pas créé de compte ? Ignorez cet e-mail.\n\nRailWorld Europe'],
    de: ['Bestätige deine E-Mail-Adresse für RailWorld Europe', 'Hallo {name},\n\nbitte bestätige deine E-Mail-Adresse über diesen Link (24 Stunden gültig):\n{link}\n\nDu hast kein Konto angelegt? Dann ignoriere diese E-Mail.\n\nRailWorld Europe'],
  },
  reset: {
    nl: ['Wachtwoord herstellen – RailWorld Europe', 'Hallo {name},\n\nVia deze link kies je een nieuw wachtwoord (1 uur geldig, eenmalig):\n{link}\n\nHeb je dit niet aangevraagd? Negeer deze e-mail; je wachtwoord blijft ongewijzigd.\n\nRailWorld Europe'],
    en: ['Reset your password – RailWorld Europe', 'Hello {name},\n\nUse this link to choose a new password (valid for 1 hour, single use):\n{link}\n\nDid not request this? Ignore this e-mail; your password stays unchanged.\n\nRailWorld Europe'],
    fr: ['Réinitialiser votre mot de passe – RailWorld Europe', 'Bonjour {name},\n\nChoisissez un nouveau mot de passe avec ce lien (valable 1 heure, usage unique) :\n{link}\n\nVous n’avez rien demandé ? Ignorez cet e-mail.\n\nRailWorld Europe'],
    de: ['Passwort zurücksetzen – RailWorld Europe', 'Hallo {name},\n\nüber diesen Link wählst du ein neues Passwort (1 Stunde gültig, einmalig):\n{link}\n\nNicht angefordert? Ignoriere diese E-Mail; dein Passwort bleibt unverändert.\n\nRailWorld Europe'],
  },
  security: {
    nl: ['Beveiligingsmelding – RailWorld Europe', 'Hallo {name},\n\n{what}\n\nWas jij dit niet? Wijzig meteen je wachtwoord en neem contact op met support.\n\nRailWorld Europe'],
    en: ['Security notice – RailWorld Europe', 'Hello {name},\n\n{what}\n\nNot you? Change your password immediately and contact support.\n\nRailWorld Europe'],
    fr: ['Avis de sécurité – RailWorld Europe', 'Bonjour {name},\n\n{what}\n\nCe n’était pas vous ? Changez immédiatement votre mot de passe et contactez le support.\n\nRailWorld Europe'],
    de: ['Sicherheitshinweis – RailWorld Europe', 'Hallo {name},\n\n{what}\n\nWarst du das nicht? Ändere sofort dein Passwort und kontaktiere den Support.\n\nRailWorld Europe'],
  },
  // 9.4.1 winkel: betaalinstructies en betalingsbevestiging
  order_placed: {
    nl: ['Bestelling {orderNo} – betaalinstructies', 'Hallo {name},\n\nBedankt voor je bestelling van {product}.\n\nBetaal via overschrijving:\n  Bestelling:   {orderNo}\n  Bedrag:       {amount}\n  Begunstigde:  {beneficiary}\n  IBAN:         {iban}\n  BIC:          {bic}\n  Mededeling:   {reference}\n\nGebruik exact deze gestructureerde mededeling. Betaal binnen {days} dagen.\nZodra wij de betaling op onze rekening zien, wordt je licentie automatisch aan je account gekoppeld. Je hoeft geen code in te voeren.\n\nJe bestellingen: {link}\n\nVerkoper: {seller}{test}\n\nRailWorld Europe'],
    en: ['Order {orderNo} – payment instructions', 'Hello {name},\n\nThank you for ordering {product}.\n\nPlease pay by bank transfer:\n  Order:        {orderNo}\n  Amount:       {amount}\n  Beneficiary:  {beneficiary}\n  IBAN:         {iban}\n  BIC:          {bic}\n  Reference:    {reference}\n\nUse exactly this structured reference. Please pay within {days} days.\nAs soon as we see the payment in our account, your licence is linked to your account automatically. No code is needed.\n\nYour orders: {link}\n\nSeller: {seller}{test}\n\nRailWorld Europe'],
    fr: ['Commande {orderNo} – instructions de paiement', 'Bonjour {name},\n\nMerci pour votre commande de {product}.\n\nPayez par virement :\n  Commande :       {orderNo}\n  Montant :        {amount}\n  Bénéficiaire :   {beneficiary}\n  IBAN :           {iban}\n  BIC :            {bic}\n  Communication :  {reference}\n\nUtilisez exactement cette communication structurée. Payez dans les {days} jours.\nDès que nous voyons le paiement sur notre compte, votre licence est liée automatiquement à votre compte. Aucun code n’est nécessaire.\n\nVos commandes : {link}\n\nVendeur : {seller}{test}\n\nRailWorld Europe'],
    de: ['Bestellung {orderNo} – Zahlungsanweisungen', 'Hallo {name},\n\ndanke für deine Bestellung von {product}.\n\nBitte per Überweisung zahlen:\n  Bestellung:        {orderNo}\n  Betrag:            {amount}\n  Empfänger:         {beneficiary}\n  IBAN:              {iban}\n  BIC:               {bic}\n  Verwendungszweck:  {reference}\n\nBitte genau diesen strukturierten Verwendungszweck angeben. Zahlung innerhalb von {days} Tagen.\nSobald die Zahlung auf unserem Konto eingeht, wird deine Lizenz automatisch mit deinem Konto verknüpft. Du brauchst keinen Code.\n\nDeine Bestellungen: {link}\n\nVerkäufer: {seller}{test}\n\nRailWorld Europe'],
  },
  order_paid: {
    nl: ['Betaling ontvangen – {orderNo}', 'Hallo {name},\n\nWe hebben je betaling van {amount} voor {product} ontvangen.\nBetalingsbevestiging: {confirmationNo}\nBestelling: {orderNo} · mededeling {reference}\n\nJe licentie staat nu op je account en de gekochte onderdelen zijn meteen beschikbaar: {link}\n\nVerkoper: {seller}{test}\n\nRailWorld Europe'],
    en: ['Payment received – {orderNo}', 'Hello {name},\n\nWe have received your payment of {amount} for {product}.\nPayment confirmation: {confirmationNo}\nOrder: {orderNo} · reference {reference}\n\nYour licence is now on your account and the purchased content is available right away: {link}\n\nSeller: {seller}{test}\n\nRailWorld Europe'],
    fr: ['Paiement reçu – {orderNo}', 'Bonjour {name},\n\nNous avons reçu votre paiement de {amount} pour {product}.\nConfirmation de paiement : {confirmationNo}\nCommande : {orderNo} · communication {reference}\n\nVotre licence est maintenant sur votre compte et le contenu acheté est disponible immédiatement : {link}\n\nVendeur : {seller}{test}\n\nRailWorld Europe'],
    de: ['Zahlung erhalten – {orderNo}', 'Hallo {name},\n\nwir haben deine Zahlung von {amount} für {product} erhalten.\nZahlungsbestätigung: {confirmationNo}\nBestellung: {orderNo} · Verwendungszweck {reference}\n\nDeine Lizenz ist jetzt in deinem Konto und die gekauften Inhalte sind sofort verfügbar: {link}\n\nVerkäufer: {seller}{test}\n\nRailWorld Europe'],
  },
  // 9.5 Store 3.0: herinnering en automatische annulering
  order_reminder: {
    nl: ['Herinnering: bestelling {orderNo} is nog niet betaald', 'Hallo {name},\n\nWe hebben voor je bestelling van {product} nog geen betaling ontvangen.\n\n  Bestelling:   {orderNo}\n  Bedrag:       {amount}\n  Begunstigde:  {beneficiary}\n  IBAN:         {iban}\n  BIC:          {bic}\n  Mededeling:   {reference}\n\nBetaal uiterlijk op {dueDate}. Daarna wordt de bestelling automatisch geannuleerd{cancelNote}.\nAl betaald? Dan kruisen onze berichten elkaar; een overschrijving kan enkele werkdagen duren.\n\nJe bestellingen: {link}{test}\n\nRailWorld Europe'],
    en: ['Reminder: order {orderNo} has not been paid yet', 'Hello {name},\n\nWe have not yet received payment for your order of {product}.\n\n  Order:        {orderNo}\n  Amount:       {amount}\n  Beneficiary:  {beneficiary}\n  IBAN:         {iban}\n  BIC:          {bic}\n  Reference:    {reference}\n\nPlease pay by {dueDate}. After that the order is cancelled automatically{cancelNote}.\nAlready paid? Then our messages crossed; a bank transfer can take a few business days.\n\nYour orders: {link}{test}\n\nRailWorld Europe'],
    fr: ['Rappel : la commande {orderNo} n’est pas encore payée', 'Bonjour {name},\n\nNous n’avons pas encore reçu le paiement de votre commande de {product}.\n\n  Commande :       {orderNo}\n  Montant :        {amount}\n  Bénéficiaire :   {beneficiary}\n  IBAN :           {iban}\n  BIC :            {bic}\n  Communication :  {reference}\n\nVeuillez payer au plus tard le {dueDate}. Ensuite, la commande sera annulée automatiquement{cancelNote}.\nDéjà payé ? Nos messages se sont croisés ; un virement peut prendre quelques jours ouvrables.\n\nVos commandes : {link}{test}\n\nRailWorld Europe'],
    de: ['Erinnerung: Bestellung {orderNo} ist noch nicht bezahlt', 'Hallo {name},\n\nfür deine Bestellung von {product} ist noch keine Zahlung eingegangen.\n\n  Bestellung:        {orderNo}\n  Betrag:            {amount}\n  Empfänger:         {beneficiary}\n  IBAN:              {iban}\n  BIC:               {bic}\n  Verwendungszweck:  {reference}\n\nBitte zahle bis spätestens {dueDate}. Danach wird die Bestellung automatisch storniert{cancelNote}.\nSchon bezahlt? Dann haben sich unsere Nachrichten überschnitten; eine Überweisung kann einige Werktage dauern.\n\nDeine Bestellungen: {link}{test}\n\nRailWorld Europe'],
  },
  order_cancelled: {
    nl: ['Bestelling {orderNo} geannuleerd', 'Hallo {name},\n\nJe bestelling {orderNo} ({product}, {amount}) is geannuleerd omdat we binnen de betaaltermijn geen betaling ontvingen.\nHeb je toch betaald? Antwoord dan op deze e-mail of neem contact op met support; we zoeken het op en activeren je licentie of betalen terug.\n\nJe bestellingen: {link}{test}\n\nRailWorld Europe'],
    en: ['Order {orderNo} cancelled', 'Hello {name},\n\nYour order {orderNo} ({product}, {amount}) was cancelled because we did not receive payment within the payment term.\nDid you pay after all? Reply to this e-mail or contact support; we will look it up and activate your licence or refund you.\n\nYour orders: {link}{test}\n\nRailWorld Europe'],
    fr: ['Commande {orderNo} annulée', 'Bonjour {name},\n\nVotre commande {orderNo} ({product}, {amount}) a été annulée car nous n’avons pas reçu de paiement dans le délai prévu.\nVous avez quand même payé ? Répondez à cet e-mail ou contactez le support ; nous vérifierons et activerons votre licence ou vous rembourserons.\n\nVos commandes : {link}{test}\n\nRailWorld Europe'],
    de: ['Bestellung {orderNo} storniert', 'Hallo {name},\n\ndeine Bestellung {orderNo} ({product}, {amount}) wurde storniert, weil innerhalb der Zahlungsfrist keine Zahlung eingegangen ist.\nDu hast doch bezahlt? Antworte auf diese E-Mail oder kontaktiere den Support; wir prüfen das und aktivieren deine Lizenz oder erstatten den Betrag.\n\nDeine Bestellungen: {link}{test}\n\nRailWorld Europe'],
  },
};
export const SECURITY_TEXT = {
  password_changed: { nl: 'Je wachtwoord is gewijzigd.', en: 'Your password was changed.', fr: 'Votre mot de passe a été modifié.', de: 'Dein Passwort wurde geändert.' },
  mfa_enabled: { nl: 'Tweestapsverificatie is ingeschakeld.', en: 'Two-step verification was enabled.', fr: 'La vérification en deux étapes a été activée.', de: 'Die Zwei-Schritt-Verifizierung wurde aktiviert.' },
  mfa_disabled: { nl: 'Tweestapsverificatie is uitgeschakeld.', en: 'Two-step verification was disabled.', fr: 'La vérification en deux étapes a été désactivée.', de: 'Die Zwei-Schritt-Verifizierung wurde deaktiviert.' },
  account_deleted: { nl: 'Je account is verwijderd. Je gegevens worden binnen de bewaartermijn definitief gewist.', en: 'Your account was deleted. Your data will be erased permanently within the retention period.', fr: 'Votre compte a été supprimé. Vos données seront définitivement effacées dans le délai de conservation.', de: 'Dein Konto wurde gelöscht. Deine Daten werden innerhalb der Aufbewahrungsfrist endgültig gelöscht.' },
};

// 9.5: HTML-versie van een tekstmail. Alles wordt ge-escaped; alleen http(s)-links worden klikbaar. Geen externe afbeeldingen of trackers.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export function toHtml(subject, text, locale = 'nl') {
  const blocks = String(text).split(/\n{2,}/).map((b) => {
    const lines = b.split('\n');
    if (lines.every((l) => /^ {2}\S/.test(l))) return '<table role="presentation" style="border-collapse:collapse;margin:8px 0;font-size:15px">' + lines.map((l) => { const m = /^ {2}(.+?):\s+(.*)$/.exec(l) || [null, l.trim(), ''];
      return `<tr><td style="padding:4px 16px 4px 0;color:#5b6472;white-space:nowrap">${esc(m[1])}</td><td style="padding:4px 0;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:600">${esc(m[2])}</td></tr>`; }).join('') + '</table>';
    if (/^\*\*\*.*\*\*\*$/.test(b.trim())) return `<p style="background:#fff3cd;border:1px solid #e0c36a;padding:10px;border-radius:6px;font-weight:700">${esc(b.trim().replace(/^\*+\s*|\s*\*+$/g, ''))}</p>`;
    return '<p style="margin:0 0 14px">' + esc(b).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#c8102e">${u}</a>`).replace(/\n/g, '<br>') + '</p>'; }).join('');
  return `<!doctype html><html lang="${esc(locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>`
    + `<body style="margin:0;background:#f2f4f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d2330">`
    + `<div style="max-width:600px;margin:0 auto;padding:24px 16px"><div style="background:#c8102e;color:#fff;padding:14px 20px;border-radius:10px 10px 0 0;font-weight:700;font-size:18px">RailWorld Europe</div>`
    + `<div style="background:#fff;padding:22px 20px;border-radius:0 0 10px 10px;line-height:1.5;font-size:15px">${blocks}</div></div></body></html>`;
}

export function createMailer(cfg) {
  const m = cfg.mail; let tx = null;
  if (m.transport === 'smtp') tx = nodemailer.createTransport({ host: m.host, port: m.port, secure: m.secure, auth: m.user ? { user: m.user, pass: m.pass } : undefined, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 });
  else fs.mkdirSync(m.dir, { recursive: true });
  return {
    async send(kind, to, locale, vars) {
      const L = T[kind][locale] || T[kind].nl; const fill = s => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
      const msg = { from: m.from, to, subject: fill(L[0]), text: fill(L[1]) }; msg.html = toHtml(msg.subject, msg.text, locale); // 9.5: ook HTML (zelfde inhoud, tekstversie blijft)
      if (tx) { await tx.sendMail(msg); return { ok: true }; }
      const f = path.join(m.dir, `${Date.now()}-${kind}-${String(to).replace(/[^a-z0-9@._-]/gi, '_')}.json`); fs.writeFileSync(f, JSON.stringify({ ...msg, kind, at: new Date().toISOString() }, null, 1)); return { ok: true, file: f };
    },
    async verify() { if (!tx) return { ok: true, transport: 'file' }; try { await tx.verify(); return { ok: true, transport: 'smtp' }; } catch (e) { return { ok: false, transport: 'smtp', error: e.message }; } },
  };
}
