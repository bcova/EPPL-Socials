/**
 * Gift card emails for the EPPL Staff Hub (TEST VERSION)
 *
 * Every email goes ONLY to the Google account that sets this up.
 * The Hub sends its sign-in pass and the id of a redemption. This script uses the pass to look
 * the redemption up in Firebase, so a stranger who finds the link can't make it send anything.
 */
const HUB = 'https://bcova.github.io/EPPL-Socials/';
const RECORD = 'https://firestore.googleapis.com/v1/projects/eppl-socials/databases/(default)/documents/artifacts/eppl-staff-hub/public/data/pointsTest/state';
const CARDS = { pompei: 'Pompei', culvers: 'Culver’s', dunkin: 'Dunkin’', starbucks: 'Starbucks', amazon: 'Amazon' };

/** Run this one once by hand, so Google can ask for your permission. */
function setUp() {
  UrlFetchApp.fetch(HUB);
  PropertiesService.getScriptProperties().getKeys();
  send('The gift card script is ready', 'Next step: deploy it as a web app, then paste its link into the Hub.');
}

/** The Hub calls this one. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const ask = JSON.parse(e.postData.contents);
    const answer = UrlFetchApp.fetch(RECORD, { headers: { Authorization: 'Bearer ' + ask.token }, muteHttpExceptions: true });
    if (answer.getResponseCode() !== 200) return reply({ ok: false, error: 'Firebase said no (' + answer.getResponseCode() + ')' });
    if (ask.event === 'test') {
      send('Hub email test', 'It works! The Hub can send gift card emails.');
      return reply({ ok: true });
    }
    const record = plain({ mapValue: { fields: JSON.parse(answer.getContentText()).fields } });
    const card = (record.cards || []).filter(function (c) { return c.id === ask.id; })[0];
    if (!card) return reply({ ok: false, error: 'No such redemption' });
    if (ask.event !== 'redeemed' && !(ask.event === 'ready' && card.status === 'ready')) return reply({ ok: false, error: 'Nothing to send' });

    // never send the same email twice
    const sent = PropertiesService.getScriptProperties(), key = ask.event + '_' + card.id;
    if (sent.getProperty(key)) return reply({ ok: true, again: true });

    const name = CARDS[card.card] || 'gift';
    if (ask.event === 'redeemed') {
      send('You redeemed 20 points 🎁', 'Hi ' + card.who + ',\n\nYou picked a ' + name + ' $5 gift card. You have ' + card.left + ' points left.\n\nWe’ll email you when it’s ready to pick up.', 'the staff member');
      send(card.who + ' redeemed a ' + name + ' $5 card', 'Get the card ready, then open the Hub, tap your name, then Kudos points, then Requests.\n\n' + HUB, 'the gift card admin');
      if (card.stockLeft <= 1) send(name + ' gift cards are ' + (card.stockLeft ? 'running low' : 'out'), card.stockLeft + ' left to redeem. After you buy more, add them in the Hub under Kudos points, then On hand.\n\n' + HUB, 'the gift card admin');
    } else {
      send('Your gift card is ready! 🎉', 'Hi ' + card.who + ',\n\nYour ' + name + ' $5 gift card is ready. Stop by and see an admin to pick it up.', 'the staff member');
    }
    sent.setProperty(key, '1');
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function send(subject, body, later) {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), '[Test] ' + subject, body + (later ? '\n\n(Test email. When this is live, it goes to ' + later + '.)' : ''), { name: 'EPPL Staff Hub' });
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
