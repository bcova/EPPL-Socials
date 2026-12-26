/**
 * Gift card emails for the EPPL Staff Hub
 *
 * The Hub sends its sign-in pass and the id of a redemption. This script uses the pass to look the
 * redemption up in Firebase and writes the email from what it finds there, so a stranger who has
 * the link can't make it send anything.
 *
 * While points are off (practice), every email goes only to the account that set this up.
 * After changing this code: Deploy > Manage deployments > pencil > Version: New version > Deploy.
 */
const HUB = 'https://bcova.github.io/EPPL-Socials/';
const STAFF = /^[^@\s,;<>]+@elmwoodparklibrary\.org$/;
const POINTS = 'https://firestore.googleapis.com/v1/projects/eppl-socials/databases/(default)/documents/artifacts/eppl-staff-hub/public/data/points/';
const CARDS = { pompei: 'Pompei', culvers: 'Culver’s', dunkin: 'Dunkin’', starbucks: 'Starbucks', amazon: 'Amazon' };

/** Run this one once by hand, so Google can ask for your permission. */
function setUp() {
  UrlFetchApp.fetch(HUB);
  PropertiesService.getScriptProperties().getKeys();
  send([owner()], 'The gift card script is ready', ['Next step: deploy it, then check its link in the Hub under Kudos points, then Setup.']);
}

/** The Hub calls this one. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const ask = JSON.parse(e.postData.contents);
    const settings = look('settings', ask.token);
    if (!settings) return reply({ ok: false, error: 'Firebase said no' });
    if (ask.event === 'test') {
      // only someone who can open the practice area may send a test
      if (!mayOpen('practice', ask.token)) return reply({ ok: false, error: 'Not allowed' });
      send([owner()], 'Hub email test', ['It works! The Hub can send gift card emails.'], 'Open the Hub', HUB);
      return reply({ ok: true });
    }
    const live = ask.space === 'live';
    if ((!live && ask.space !== 'practice') || !/^\w+$/.test(ask.id || '')) return reply({ ok: false, error: 'Bad request' });
    const card = look((live ? 'live' : 'practice') + '/cards/' + ask.id, ask.token);
    if (!card) return reply({ ok: false, error: 'No such redemption' });
    const fits = { redeemed: true, ready: card.status === 'ready', problem: card.status === 'problem' };
    if (fits[ask.event] !== true) return reply({ ok: false, error: 'Nothing to send' });

    // never send the same email twice
    const sent = PropertiesService.getScriptProperties(), key = ask.event + '_' + ask.id;
    if (sent.getProperty(key)) return reply({ ok: true, again: true });

    const name = CARDS[card.card] || 'gift';
    const them = live ? [card.who] : [owner()];
    const chosen = live ? (settings.handlers || []) : [];
    const admins = chosen.length ? chosen : [owner()];
    const tag = live ? '' : '[Practice] ', mine = HUB + '#my-points';
    if (ask.event === 'redeemed') {
      send(them, tag + 'You redeemed 20 points 🎁', ['Hi ' + card.name + ',', 'You picked a ' + name + ' $5 gift card. You have ' + points(card.left) + ' left.', 'We’ll email you when it’s ready to pick up.'], 'See my points', mine);
      send(admins, tag + card.name + ' redeemed a ' + name + ' $5 card', ['Get the card ready, then open the request and tap “Ready to pick up”. They’ll get an email.'], 'Open request', HUB + '#gift-cards/' + ask.id);
      if (card.stockLeft <= 1) send(admins, tag + name + ' gift cards are ' + (card.stockLeft ? 'running low' : 'out'), [card.stockLeft + ' left to redeem.', 'After you buy more, add them in the Hub under Kudos points, then On hand.'], 'Open the Hub', HUB);
    } else if (ask.event === 'ready') {
      send(them, tag + 'Your gift card is ready! 🎉', ['Hi ' + card.name + ',', 'Your ' + name + ' $5 gift card is ready. Stop by and see an admin to pick it up.'], 'See my points', mine);
    } else {
      send(them, tag + 'Your 20 points are back', ['Hi ' + card.name + ',', 'There was a problem with your ' + name + ' $5 gift card: ' + card.reason, 'Your 20 points are back, so you can pick another card.'], 'See my points', mine);
    }
    sent.setProperty(key, '1');
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function owner() { return Session.getEffectiveUser().getEmail(); }
function points(n) { return n + (n === 1 ? ' point' : ' points'); }

/** Reads one record as the person who asked, so Firebase's own rules decide what they may see. */
function look(path, token) {
  const answer = get(path, token);
  if (answer.getResponseCode() !== 200) return null;
  return plain({ mapValue: { fields: JSON.parse(answer.getContentText()).fields || {} } });
}

function get(path, token) {
  return UrlFetchApp.fetch(POINTS + path, { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true });
}

/** 404 means allowed to look, but nothing is saved there yet. */
function mayOpen(path, token) {
  return [200, 404].indexOf(get(path, token).getResponseCode()) >= 0;
}

function send(to, subject, lines, button, link) {
  const list = to.filter(function (a) { return STAFF.test(a); }); // library addresses only
  if (!list.length) throw new Error('No library address to send to');
  const text = lines.join('\n\n') + (button ? '\n\n' + button + ': ' + link : '');
  const html = '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#16301F;max-width:480px">' +
    lines.map(function (l) { return '<p>' + safe(l) + '</p>'; }).join('') +
    (button ? '<p style="margin:22px 0"><a href="' + safe(link) + '" style="background:#1F7A3F;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px;display:inline-block">' + safe(button) + '</a></p>' : '') +
    '<p style="font-size:12px;color:#6b7280">EPPL Staff Hub</p></div>';
  MailApp.sendEmail(list.join(','), subject.replace(/\s+/g, ' '), text, { name: 'EPPL Staff Hub', htmlBody: html });
}

function safe(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function reply(answer) {
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

/** Firebase wraps every value in its type; this unwraps them. */
function plain(v) {
  if (v.mapValue) {
    const out = {}, fields = v.mapValue.fields || {};
    Object.keys(fields).forEach(function (k) { out[k] = plain(fields[k]); });
    return out;
  }
  if (v.arrayValue) return (v.arrayValue.values || []).map(plain);
  if (v.integerValue !== undefined) return Number(v.integerValue);
  return Object.keys(v).length ? v[Object.keys(v)[0]] : null;
}
