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
};
export const SECURITY_TEXT = {
  password_changed: { nl: 'Je wachtwoord is gewijzigd.', en: 'Your password was changed.', fr: 'Votre mot de passe a été modifié.', de: 'Dein Passwort wurde geändert.' },
  mfa_enabled: { nl: 'Tweestapsverificatie is ingeschakeld.', en: 'Two-step verification was enabled.', fr: 'La vérification en deux étapes a été activée.', de: 'Die Zwei-Schritt-Verifizierung wurde aktiviert.' },
  mfa_disabled: { nl: 'Tweestapsverificatie is uitgeschakeld.', en: 'Two-step verification was disabled.', fr: 'La vérification en deux étapes a été désactivée.', de: 'Die Zwei-Schritt-Verifizierung wurde deaktiviert.' },
  account_deleted: { nl: 'Je account is verwijderd. Je gegevens worden binnen de bewaartermijn definitief gewist.', en: 'Your account was deleted. Your data will be erased permanently within the retention period.', fr: 'Votre compte a été supprimé. Vos données seront définitivement effacées dans le délai de conservation.', de: 'Dein Konto wurde gelöscht. Deine Daten werden innerhalb der Aufbewahrungsfrist endgültig gelöscht.' },
};

export function createMailer(cfg) {
  const m = cfg.mail; let tx = null;
  if (m.transport === 'smtp') tx = nodemailer.createTransport({ host: m.host, port: m.port, secure: m.secure, auth: m.user ? { user: m.user, pass: m.pass } : undefined, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000 });
  else fs.mkdirSync(m.dir, { recursive: true });
  return {
    async send(kind, to, locale, vars) {
      const L = T[kind][locale] || T[kind].nl; const fill = s => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
      const msg = { from: m.from, to, subject: fill(L[0]), text: fill(L[1]) };
      if (tx) { await tx.sendMail(msg); return { ok: true }; }
      const f = path.join(m.dir, `${Date.now()}-${kind}-${String(to).replace(/[^a-z0-9@._-]/gi, '_')}.json`); fs.writeFileSync(f, JSON.stringify({ ...msg, kind, at: new Date().toISOString() }, null, 1)); return { ok: true, file: f };
    },
    async verify() { if (!tx) return { ok: true, transport: 'file' }; try { await tx.verify(); return { ok: true, transport: 'smtp' }; } catch (e) { return { ok: false, transport: 'smtp', error: e.message }; } },
  };
}
