// Reads order pages in a signed-in browser tab and turns what they show into Purchases rows.
// The page expressions return only orders that are new or not finished yet, so their output stays short.
const DAY = 86_400_000;
const LOOKBACK_DAYS = 60;
const FINAL = new Set(["delivered", "returned", "cancelled"]);
const RANK = { ordered: 0, shipped: 1, in_transit: 2, out_for_delivery: 3, delivered: 4 };
const NUMBER = {
  amazon_uk: /^\d{3}-\d{7}-\d{7}$/, amazon_de: /^\d{3}-\d{7}-\d{7}$/,
  ebay: /^\d{2}-\d{5}-\d{5}$/, skroutz: /^\d{6}-\d{7}$/,
};

const amazonExpression = (skip, cut) => `(()=>{const S=${skip},C=${cut},c=[...document.querySelectorAll('.order-card')],q=(e,s)=>[...e.querySelectorAll(s)];return{ok:/your-orders/.test(location.pathname)&&(c.length>0||/0 orders|have not placed/i.test(document.body.innerText)),rows:c.map(x=>{const t=x.innerText,g=r=>(t.match(r)||[])[1]||'';return{n:g(/(\\d{3}-\\d{7}-\\d{7})/),d:g(/ORDER PLACED\\s*(.+)/i),p:g(/TOTAL\\s*(.+)/i),s:q(x,'.delivery-box__primary-text').map(y=>y.innerText.trim()),i:q(x,'.yohtmlc-product-title').map(y=>y.innerText.trim().slice(0,90)),k:(q(x,'a[href*="shipmentId="]').map(a=>a.href.match(/shipmentId=(\\w+)/)[1]))[0]||''}}).filter(r=>r.n&&!S.includes(r.n)&&Date.parse(r.d)>C)}})()`;

const ebayExpression = (skip, cut) => `(async()=>{const S=${skip},C=${cut},c=[...document.querySelectorAll('.m-order-card')],rows=[];for(const x of c){const t=x.innerText,g=r=>(t.match(r)||[])[1]||'',n=x.dataset.orderId,d=g(/Order date:\\s*(\\d+ \\w+,? \\d{4})/);if(S.includes(n)||!(Date.parse(d)>C))continue;const r={n,d,p:g(/Order total:\\s*(\\S+ ?[\\d.,]+)/),s:x.querySelector('.primaryMessage')?.innerText.trim()||'',e:[...x.querySelectorAll('.fake-notice__title')].map(y=>y.innerText.trim())[0]||'',i:[...x.querySelectorAll('.title-heading')].map(y=>y.innerText.trim().slice(0,90))},a=[...x.querySelectorAll('a[href*="/ship/trk/"]')][0];if(a){r.u=a.href;const h=new DOMParser().parseFromString(await(await fetch(a.href)).text(),'text/html');h.querySelectorAll('script,style').forEach(y=>y.remove());const b=h.body.textContent.replace(/\\s+/g,' ');r.a=(b.match(/Arrives (.{3,30}?)(?=Latest|[A-Z][a-z]{3,}|On its)/)||[])[1]||'';const m=b.match(/Delivery history(.{2,30}?): ?([A-Z0-9]{8,30}?)(?=(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) \\d)(.{5,220})/);if(m){r.c=m[1];r.k=m[2];r.v=m[3].split(/(?=(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) \\d{1,2} [A-Z][a-z]{2}\\d)/)[0].slice(0,190)}}rows.push(r)}return{ok:location.host==='www.ebay.co.uk'&&c.length>0,rows}})()`;

const skroutzExpression = (skip, cut) => `(async()=>{const S=${skip},C='${cut}',c=[...document.querySelectorAll('.suborder-card')],M={};for(const x of c){const n=(x.innerText.match(/\\d{6}-\\d{7}/)||[])[0],a=x.querySelector('a[href*="suborder_uuid"]');if(!n||!a||S.includes(n)||n.slice(0,6)<C)continue;(M[n]=M[n]||[]).push({u:a.href,h:x.innerText.slice(0,80)})}const rows=[];for(const n in M){const r={n,i:[],k:[],s:[],e:[]};for(const o of M[n]){const h=new DOMParser().parseFromString(await(await fetch(o.u)).text(),'text/html'),t=h.body.textContent.replace(/\\s+/g,' '),g=q=>(t.match(q)||[])[1]||'',D='\\\\s*(\\\\d{1,2} [Α-ώ]+ \\\\d{4})',f=l=>g(new RegExp(l+D));r.u=r.u||o.u;for(const y of h.querySelectorAll('.suborder-item-media p a')){const z=y.textContent.trim().slice(0,90);if(z&&!r.i.includes(z))r.i.push(z)}r.p=g(/Σύνολο\\s*([\\d.,]+ €)/);r.d=g(/Ημ\\. παραγγελίας (\\d\\d\\/\\d\\d\\/\\d{4})/);const w=g(/Αριθμός αποστολής: (\\w+)/);if(w&&!r.k.includes(w))r.k.push(w);const E=f('Ολοκληρώθηκε');r.s.push(/Ακυρ/.test(o.h)?'cancelled':/Επιστρ/.test(o.h)?'returned':/completed/.test([...c].find(y=>y.innerHTML.includes(o.u.split('uuid=')[1]))?.className||'')||E?'delivered':f('Σε δρομολόγιο παράδοσης')?'out_for_delivery':f('Παραδόθηκε στην courier')?'in_transit':'ordered');r.e.push(E||g(/Θα παραλάβεις: (.{4,45}?)(?= Σημείο| Διεύθυνση| Μεταφορική)/))}rows.push(r)}return{ok:location.pathname.startsWith('/account/orders')&&c.length>0,rows}})()`;

export const SOURCES = [
  { source: "skroutz", store: "skroutz", url: "https://www.skroutz.gr/account/orders", expression: skroutzExpression },
  { source: "ebay", store: "ebay", url: "https://www.ebay.co.uk/mye/myebay/purchase", expression: ebayExpression },
  { source: "amazon_uk", store: "amazon", url: "https://www.amazon.co.uk/your-orders/orders", expression: amazonExpression },
  { source: "amazon_de", store: "amazon", url: "https://www.amazon.de/-/en/your-orders/orders", expression: amazonExpression },
];

const pad = value => String(value).padStart(2, "0");
const iso = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function planFor(purchases, now = new Date()) {
  const cutoff = new Date(now.getTime() - LOOKBACK_DAYS * DAY);
  const since = iso(cutoff);
  return SOURCES.map(({ source, store, url, expression }) => {
    const finished = purchases.filter(p => p.store === store && FINAL.has(p.status) && p.order_date >= since &&
      NUMBER[source].test(p.order_number)).map(p => p.order_number);
    const cut = source === "skroutz" ? since.slice(2).replaceAll("-", "") : cutoff.getTime();
    return { source, url, expression: expression(JSON.stringify(finished), cut) };
  });
}

const plain = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const MONTHS = [
  ["jan", "ιαν"], ["feb", "φεβ"], ["mar", "μαρ"], ["apr", "απρ"], ["may", "μαι"], ["jun", "ιουν"],
  ["jul", "ιουλ"], ["aug", "αυγ"], ["sep", "σεπ"], ["oct", "οκτ"], ["nov", "νοε"], ["dec", "δεκ"],
];
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

// Finds the last date in a store's wording. A date without a year is the one closest to today.
export function readDate(text, now = new Date()) {
  const value = plain(text ?? "");
  const numeric = /(\d{2})\/(\d{2})\/(\d{4})/.exec(value);
  if (numeric) return `${numeric[3]}-${numeric[2]}-${numeric[1]}`;
  let found = "";
  for (const [, day, name, year] of value.matchAll(/(\d{1,2})\s+([a-zα-ω]{3,})[.,]?(?:\s+(\d{4}))?/gu)) {
    const month = MONTHS.findIndex(names => names.some(prefix => name.startsWith(prefix)));
    if (month < 0 || day < 1 || day > 31) continue;
    const years = year ? [Number(year)] : [-1, 0, 1].map(step => now.getFullYear() + step);
    const dates = years.map(y => new Date(y, month, Number(day), 12));
    found = iso(dates.sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0]);
  }
  if (found) return found;
  const later = days => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12));
  if (/\btoday\b/.test(value)) return later(0);
  if (/\btomorrow\b/.test(value)) return later(1);
  const weekday = WEEKDAYS.findIndex(name => value.includes(name));
  return weekday < 0 ? "" : later((weekday - now.getDay() + 7) % 7);
}

export function readMoney(text) {
  const currency = /€|EUR/.test(text) ? "EUR" : /£|GBP/.test(text) ? "GBP" : /\$|USD/.test(text) ? "USD" : null;
  const digits = /\d[\d.,]*/.exec(text ?? "")?.[0];
  if (!currency || !digits) return null;
  const [, whole, cents = ""] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(digits);
  const amount = Number(whole.replace(/[.,]/g, "")) * 100 + Number(cents.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? { cost_cents: amount, currency } : null;
}

export function readStatus(text) {
  const value = (text ?? "").toLowerCase();
  if (/cancel/.test(value)) return "cancelled";
  if (/refund|return (complete|received|started)|returned/.test(value)) return "returned";
  if (/attempted|tried to deliver|unable to|undeliverable|delayed/.test(value)) return "in_transit";
  if (/out for delivery/.test(value)) return "out_for_delivery";
  if (/not (yet )?(dispatched|shipped)|preparing/.test(value)) return "ordered";
  if (/\bdelivered\b/.test(value)) return "delivered";
  if (/on (its|the) way|in transit|tracking available/.test(value)) return "in_transit";
  if (/dispatched|shipped|posted/.test(value)) return "shipped";
  return "ordered";
}

// An order sent in several parcels is only as far along as its slowest one.
function slowest(statuses) {
  const moving = statuses.filter(status => status in RANK);
  return moving.length ? moving.sort((a, b) => RANK[a] - RANK[b])[0] : statuses[0] ?? "ordered";
}

export function toPurchase(source, row, now = new Date()) {
  const money = readMoney(row.p ?? "");
  const titles = (row.i ?? []).filter(Boolean);
  const order_date = readDate(row.d, now);
  if (!NUMBER[source]?.test(row.n ?? "") || !money || !titles.length || !order_date) return null;
  const store = SOURCES.find(item => item.source === source).store;
  const purchase = {
    item: (titles.length > 2 ? `${titles[0]} + ${titles.length - 1} more items` : titles.join(" + ")).slice(0, 160),
    store, store_other: "", status: "ordered", ...money, order_date, expected_date: "", order_number: row.n,
    tracking_number: "", tracking_url: "", order_url: "", notes: "",
  };
  if (store === "amazon") {
    const site = source === "amazon_uk" ? "https://www.amazon.co.uk" : "https://www.amazon.de/-/en";
    purchase.status = slowest((row.s ?? []).map(readStatus));
    purchase.expected_date = (row.s ?? []).map(text => readDate(text, now)).sort().at(-1) ?? "";
    purchase.order_url = `${site}/your-orders/order-details?orderID=${row.n}`;
    if (row.k) purchase.tracking_url = `${site}/progress-tracker/package?orderId=${row.n}&shipmentId=${encodeURIComponent(row.k)}`;
    purchase.notes = source === "amazon_uk" ? "Amazon.co.uk" : "Amazon.de";
  } else if (store === "ebay") {
    const headline = readStatus(`${row.s} ${/cancel/i.test(row.e ?? "") ? "cancelled" : ""}`);
    purchase.status = FINAL.has(headline) ? headline : row.v ? readStatus(`tracking available ${row.v}`) : headline;
    purchase.expected_date = (row.a && readDate(row.a, now)) || readDate(row.e, now);
    purchase.tracking_number = row.k ?? "";
    purchase.tracking_url = row.u ?? "";
    purchase.order_url = `https://order.ebay.co.uk/ord/show?orderId=${row.n}`;
    if (row.v) purchase.latest = `${row.c ? `${row.c}: ` : ""}${row.v.replace(/(\d)([ap]m)/, "$1$2 ").replace(/([A-Z][a-z]{2})(\d{1,2}:)/, "$1 $2")
      .replace(/([a-z.])([A-Z][A-Z -]{2,})$/, "$1 ($2)")}`;
  } else {
    purchase.status = slowest(row.s ?? []);
    purchase.expected_date = (row.e ?? []).map(text => readDate(text, now)).sort().at(-1) ?? "";
    purchase.tracking_number = (row.k ?? []).join(", ").slice(0, 120);
    purchase.tracking_url = purchase.order_url = row.u ?? "";
  }
  if (purchase.latest) purchase.notes = withLatest(purchase.notes, purchase.latest);
  return purchase;
}

const LATEST = /(?:^| · )Latest: [\s\S]*$/;

function withLatest(notes, latest) {
  const kept = notes.replace(LATEST, "");
  return `${kept}${kept ? " · " : ""}Latest: ${latest}`.slice(0, 500);
}

const FIELDS = [
  "item", "store", "store_other", "status", "cost_cents", "currency", "order_date", "expected_date",
  "order_number", "tracking_number", "tracking_url", "order_url", "notes",
];
const pick = purchase => Object.fromEntries(FIELDS.map(field => [field, purchase[field] ?? ""]));

// Returns the change needed for one order, or null. Item names, costs and notes already saved are kept,
// and a status never moves backwards.
export function mergePurchase(saved, found) {
  const current = saved.find(p => p.store === found.store && p.order_number === found.order_number);
  if (!current) return { method: "POST", body: pick(found) };
  if (FINAL.has(current.status)) return null;
  const body = pick(current);
  if (!(found.status in RANK) || RANK[found.status] > RANK[current.status] ||
      (found.status === "in_transit" && current.status === "out_for_delivery")) body.status = found.status;
  if (found.expected_date) body.expected_date = found.expected_date;
  for (const field of ["tracking_number", "tracking_url"]) if (found[field]) body[field] = found[field];
  // The last courier update means nothing once an order is finished.
  if (FINAL.has(body.status)) body.notes = body.notes.replace(LATEST, "");
  else if (found.latest) body.notes = withLatest(body.notes, found.latest);
  return FIELDS.some(field => body[field] !== (current[field] ?? "")) ? { method: "PUT", id: current.id, body } : null;
}
