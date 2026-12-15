// The order sheet's script, Google's side: its services handed to the logic
// in main.js. Built with it into sheet/Code.gs (npm run sheet).
//
// The script's settings (Project Settings → Script Properties):
//   STRIPE_SECRET_KEY   Stripe's secret key (sk_test_… first, sk_live_… to go live)
//   SITES               optional: the game's addresses, comma-separated (default: the live site)
//   ORDERS_EMAIL        optional: where slips go (default: the sheet owner's own address)
// It keeps SHEET_ID and NEXT_ORDER there itself.
import { handle, checkRecent as check, formOf, isLive, HEADERS, STATUSES, STRIPE_VERSION, StripeError, valuesOf } from './main.js';
import { SITE } from '../src/shop.js';

/* global PropertiesService, SpreadsheetApp, UrlFetchApp, MailApp, LockService, Session, Utilities, ContentService, ScriptApp */

const props = () => PropertiesService.getScriptProperties();
const book = () => {
  const id = props().getProperty('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
};

// The Orders tab, with its headings and a status to pick from.
function ordersSheet() {
  const ss = book();
  let sh = ss.getSheetByName('Orders');
  if (!sh) sh = ss.insertSheet('Orders', 0);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
    sh.getRange(2, HEADERS.indexOf('Status') + 1, Math.max(1, sh.getMaxRows() - 1), 1).setDataValidation(rule);
  }
  return sh;
}

function envOf() {
  const p = props();
  const key = (p.getProperty('STRIPE_SECRET_KEY') || '').trim();
  return {
    key,
    sites: (p.getProperty('SITES') || SITE).split(',').map((s) => s.trim()).filter(Boolean),
    stripe(method, path, params) {
      if (!key) throw new Error('No Stripe key: add STRIPE_SECRET_KEY in Project Settings → Script Properties.');
      const q = params ? formOf(params) : '';
      const get = method === 'get';
      const r = UrlFetchApp.fetch(`https://api.stripe.com${path}${get && q ? `?${q}` : ''}`, {
        method,
        muteHttpExceptions: true,
        headers: { Authorization: `Bearer ${key}`, 'Stripe-Version': STRIPE_VERSION },
        ...(get ? {} : { contentType: 'application/x-www-form-urlencoded', payload: q }),
      });
      const text = r.getContentText();
      const body = text ? JSON.parse(text) : {};
      if (r.getResponseCode() >= 300) throw new StripeError(r.getResponseCode(), body.error?.message || text);
      return body;
    },
    // The shop's list, as the site serves it now.
    list(site) {
      const r = UrlFetchApp.fetch(`${site}designs/designs.json?at=${Date.now()}`, { muteHttpExceptions: true });
      if (r.getResponseCode() !== 200) throw new Error(`designs.json: ${r.getResponseCode()}`);
      return JSON.parse(r.getContentText());
    },
    orders: {
      find(id) {
        const sh = ordersSheet();
        const last = sh.getLastRow();
        if (last < 2) return null;
        const col = HEADERS.indexOf('Stripe') + 1;
        const ids = sh.getRange(2, col, last - 1, 1).getValues();
        for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return String(sh.getRange(i + 2, 1).getValue());
        return null;
      },
      add(row) {
        ordersSheet().appendRow(valuesOf(row));
      },
    },
    nextNumber() {
      const n = Number(p.getProperty('NEXT_ORDER')) || 1;
      p.setProperty('NEXT_ORDER', String(n + 1));
      return n;
    },
    mail(subject, text) {
      MailApp.sendEmail((p.getProperty('ORDERS_EMAIL') || Session.getEffectiveUser().getEmail()).trim(), subject, text);
    },
    withLock(fn) {
      const lock = LockService.getScriptLock();
      lock.waitLock(30000);
      try {
        return fn();
      } finally {
        lock.releaseLock();
      }
    },
    now: () => Date.now(),
    format: (ms) => Utilities.formatDate(new Date(ms), Session.getScriptTimeZone(), 'd MMMM yyyy, HH:mm'),
    get sheetUrl() { return book().getUrl(); },
    log: (err) => console.error(err && err.stack ? err.stack : String(err)),
  };
}

// The page's requests: { do: 'checkout' | 'paid', … } as text (a "simple"
// request, so browsers send it from the game's site without asking first).
export function doPost(e) {
  const out = handle(e && e.postData ? e.postData.contents : '', envOf());
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Opened in a browser: is the shop set up?
export function doGet() {
  const key = (props().getProperty('STRIPE_SECRET_KEY') || '').trim();
  const out = { shop: 'TeeMasher 3000 order sheet', stripe: key ? (isLive(key) ? 'live' : 'test') : 'no key yet' };
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

// Every 10 minutes (setup() asks for it): paid orders the page didn't report.
export function checkRecent() {
  const n = check(envOf());
  if (n) console.log(`Wrote ${n} order${n === 1 ? '' : 's'} the page hadn't reported.`);
}

// Run once from the script editor: the Orders tab, the 10-minute check, and
// a test of Stripe's key. Its log says what to do next.
export function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  props().setProperty('SHEET_ID', ss.getId());
  ordersSheet();
  if (!ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'checkRecent')) {
    ScriptApp.newTrigger('checkRecent').timeBased().everyMinutes(10).create();
  }
  const env = envOf();
  if (!env.key) {
    console.log('The Orders tab is ready. Now add STRIPE_SECRET_KEY in Project Settings → Script Properties, and run setup again.');
    return;
  }
  env.stripe('get', '/v1/checkout/sessions', { limit: 1 });
  console.log(`Ready: Stripe ${isLive(env.key) ? 'LIVE' : 'test'} mode. Order slips go to ${(props().getProperty('ORDERS_EMAIL') || Session.getEffectiveUser().getEmail())}. Next: Deploy → New deployment → Web app.`);
}
