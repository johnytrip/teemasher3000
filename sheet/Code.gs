// TeeMasher 3000: the order sheet's script (step 16).
// Made by `npm run sheet` from sheet/ and src/: don't edit it here.
// Paste all of it into the order sheet's Apps Script (README, "The order
// sheet"), in place of what is there.

var TeeMasher = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// src/catalog.js
	var SLOTS = [
		"upper",
		"center",
		"bottom"
	];
	var SLOT_NAMES = {
		upper: "Upper",
		center: "Center",
		bottom: "Bottom"
	};
	var fail = (why) => {
		throw new Error(`designs.json: ${why}`);
	};
	var text = (v) => typeof v === "string" && v.trim() ? v.trim() : null;
	var isRect = (r) => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) && r[2] > 0 && r[3] > 0;
	/**
	* @returns {{
	*   parts: string[],                 the slots that have pieces, top to bottom
	*   designs: object[],               [{ id, name, artist, parts, pieces: { slot: { file, rect } } }]
	*   rows: object,                    { slot: { blank, ids } } for each of `parts`
	*   start: object,                   { upper, center, bottom }: a design id, or null for empty
	* }}
	*/
	function readList(list) {
		if (!list || typeof list !== "object") fail("not a list");
		const byId = /* @__PURE__ */ new Map();
		for (const d of Array.isArray(list.designs) ? list.designs : []) {
			var _text;
			const id = text(d === null || d === void 0 ? void 0 : d.id);
			if (!id) fail("a design without an id");
			if (byId.has(id)) fail(`two designs called "${id}"`);
			byId.set(id, {
				id,
				name: (_text = text(d.name)) !== null && _text !== void 0 ? _text : id,
				artist: text(d.artist),
				parts: [],
				pieces: {}
			});
		}
		const slots = list.slots && typeof list.slots === "object" ? list.slots : {};
		for (const k of Object.keys(slots)) if (!SLOTS.includes(k)) fail(`no slot called "${k}"`);
		const rows = {};
		for (const slot of SLOTS) {
			var _slots$slot$pieces, _slots$slot;
			const pieces = (_slots$slot$pieces = (_slots$slot = slots[slot]) === null || _slots$slot === void 0 ? void 0 : _slots$slot.pieces) !== null && _slots$slot$pieces !== void 0 ? _slots$slot$pieces : [];
			if (!Array.isArray(pieces)) fail(`${slot}: "pieces" must be a list`);
			if (pieces.length > 3) fail(`${slot}: at most 3 pieces, not ${pieces.length}`);
			const ids = [];
			for (const p of pieces) {
				const d = byId.get(p === null || p === void 0 ? void 0 : p.design);
				if (!d) fail(`${slot}: no design called "${p === null || p === void 0 ? void 0 : p.design}"`);
				if (d.pieces[slot]) fail(`${slot}: "${d.id}" has two pieces here`);
				if (!text(p.file)) fail(`${slot}: "${d.id}" has no file`);
				if (!isRect(p.rect)) fail(`${slot}: "${d.id}" has no place (rect)`);
				d.pieces[slot] = {
					file: text(p.file),
					rect: p.rect.slice()
				};
				d.parts.push(slot);
				ids.push(d.id);
			}
			if (ids.length) rows[slot] = {
				blank: slots[slot].blank === true,
				ids
			};
		}
		const parts = SLOTS.filter((s) => rows[s]);
		if (!parts.length) fail("no pieces at all");
		const designs = [...byId.values()].filter((d) => d.parts.length);
		const named = byId.get(list.start);
		const first = (named === null || named === void 0 ? void 0 : named.parts.length) && named || designs.find((d) => parts.every((p) => d.pieces[p])) || designs.find((d) => parts.every((p) => d.pieces[p] || rows[p].blank));
		const start = Object.fromEntries(SLOTS.map((s) => [s, null]));
		for (const p of parts) start[p] = (first === null || first === void 0 ? void 0 : first.pieces[p]) ? first.id : first && rows[p].blank ? null : rows[p].ids[0];
		return {
			parts,
			designs,
			rows,
			start
		};
	}
	function fullSetOf(worn) {
		var _d$parts;
		const on = SLOTS.filter((s) => worn === null || worn === void 0 ? void 0 : worn[s]);
		if (!on.length) return null;
		const d = worn[on[0]];
		if (!on.every((s) => worn[s].id === d.id)) return null;
		return ((_d$parts = d.parts) !== null && _d$parts !== void 0 ? _d$parts : SLOTS).every((s) => worn[s]) ? d : null;
	}
	var hasPiece = (worn) => SLOTS.some((s) => worn === null || worn === void 0 ? void 0 : worn[s]);
	// src/pricing.js
	var PRICES = {
		tee: 20,
		part: 5,
		shipping: {
			eu: 5,
			world: 10
		}
	};
	var ARTIST_SHARE = {
		paid: .5,
		free: .25
	};
	var CREDIT_RULES = {
		phase: "launch",
		perOrder: 1,
		fullSetBonus: 1,
		maxUsedPerOrder: 2
	};
	var REGIONS = {
		eu: {
			name: "EU",
			maxShirts: 1e400
		},
		world: {
			name: "Outside EU",
			maxShirts: 1
		}
	};
	var PART_ORDER = [
		"upper",
		"center",
		"bottom"
	];
	var FREE_ORDER = [
		["back", "bottom"],
		["back", "center"],
		["back", "upper"],
		["front", "bottom"],
		["front", "center"],
		["front", "upper"]
	];
	var cents = (eur) => Math.round(eur * 100);
	var isFullSet = (side) => !!fullSetOf(side);
	/**
	* @param {object} o
	* @param {{upper?: object|null, center?: object|null, bottom?: object|null}} o.parts
	*        the front: each a design ({id, name, artist, parts}) or null for an empty slot
	* @param {object|null} [o.back]  the back, the same shape, or null for no back
	* @param {string} o.colour      colour name, for the receipt
	* @param {'eu'|'world'} o.region
	* @param {number} o.credits     credits the player holds
	* @param {boolean} [o.gift]     a friend's gift waiting (one free piece, used first)
	* @param {number} [o.shirts=1]
	*/
	function quote({ parts, back = null, colour, region = "eu", credits = 0, gift = false, shirts = 1 }) {
		const sides = {
			front: parts,
			back
		};
		const pieces = [];
		for (const side of ["front", "back"]) {
			if (!sides[side]) continue;
			for (const p of PART_ORDER) if (sides[side][p]) pieces.push([side, p]);
		}
		const fullSides = ["front", "back"].filter((s) => isFullSet(sides[s]));
		const fullSet = fullSides.length > 0;
		const freeable = Math.min(CREDIT_RULES.maxUsedPerOrder, Math.max(0, pieces.length - 1));
		const giftUsed = gift && freeable > 0 ? 1 : 0;
		const usable = Math.max(0, Math.min(credits, freeable - giftUsed));
		const free = new Set(FREE_ORDER.filter(([s, p]) => {
			var _sides$s;
			return (_sides$s = sides[s]) === null || _sides$s === void 0 ? void 0 : _sides$s[p];
		}).slice(0, giftUsed + usable).map(([s, p]) => `${s}.${p}`));
		const lines = [{
			kind: "garment",
			label: `T-shirt · ${colour}`,
			cents: cents(PRICES.tee)
		}];
		const artists = [];
		for (const [side, p] of pieces) {
			const d = sides[side][p];
			const isFree = free.has(`${side}.${p}`);
			lines.push({
				kind: "part",
				side,
				part: p,
				label: d.name,
				artist: d.artist,
				cents: cents(PRICES.part),
				free: isFree
			});
			artists.push({
				side,
				part: p,
				artist: d.artist,
				cents: cents(PRICES.part * (isFree ? ARTIST_SHARE.free : ARTIST_SHARE.paid))
			});
		}
		if (giftUsed) lines.push({
			kind: "gift",
			label: "Gift from a friend",
			cents: -cents(PRICES.part)
		});
		if (usable) lines.push({
			kind: "credit",
			label: usable === 1 ? "1 credit" : `${usable} credits`,
			cents: -cents(PRICES.part * usable)
		});
		lines.push({
			kind: "shipping",
			label: `Shipping · ${REGIONS[region].name}`,
			cents: cents(PRICES.shipping[region])
		});
		const total = lines.reduce((sum, l) => sum + l.cents, 0);
		let earned = CREDIT_RULES.perOrder + (fullSet ? CREDIT_RULES.fullSetBonus : 0);
		if (CREDIT_RULES.phase === "later" && usable + giftUsed > 0) earned = 0;
		const problems = [];
		if (shirts > REGIONS[region].maxShirts) problems.push("Outside the EU, one t-shirt per order.");
		if (!hasPiece(parts)) problems.push("Pick at least one piece for the front.");
		if (back && !hasPiece(back)) problems.push("Pick at least one piece for the back, or remove it.");
		return {
			lines,
			total,
			fullSet,
			fullSides,
			hasBack: !!back,
			creditsUsed: usable,
			giftUsed: giftUsed === 1,
			creditsEarned: earned,
			artists,
			artistTotal: artists.reduce((s, a) => s + a.cents, 0),
			problems,
			ok: problems.length === 0
		};
	}
	var euro = (c) => `${c < 0 ? "−" : ""}€${(Math.abs(c) / 100).toFixed(Math.abs(c) % 100 ? 2 : 0)}`;
	// src/shop.js
	var COLOURS = [
		{
			id: "black",
			name: "Black"
		},
		{
			id: "cream",
			name: "Cream"
		},
		{
			id: "olive",
			name: "Olive"
		}
	];
	var SIZES = [
		{
			id: "S",
			width: 57.5,
			length: 66,
			sleeve: 21
		},
		{
			id: "M",
			width: 61,
			length: 68.5,
			sleeve: 21
		},
		{
			id: "L",
			width: 64.5,
			length: 71,
			sleeve: 20.5
		},
		{
			id: "XL",
			width: 68,
			length: 73.5,
			sleeve: 20.5
		}
	];
	// sheet/countries.js
	var EU = [
		"AT",
		"BE",
		"BG",
		"CY",
		"CZ",
		"DE",
		"DK",
		"EE",
		"ES",
		"FI",
		"FR",
		"GR",
		"HR",
		"HU",
		"IE",
		"IT",
		"LT",
		"LU",
		"LV",
		"MT",
		"NL",
		"PL",
		"PT",
		"RO",
		"SE",
		"SI",
		"SK"
	];
	var WORLD = [
		"AC",
		"AD",
		"AE",
		"AF",
		"AG",
		"AI",
		"AL",
		"AM",
		"AO",
		"AQ",
		"AR",
		"AU",
		"AW",
		"AX",
		"AZ",
		"BA",
		"BB",
		"BD",
		"BF",
		"BH",
		"BI",
		"BJ",
		"BL",
		"BM",
		"BN",
		"BO",
		"BQ",
		"BR",
		"BS",
		"BT",
		"BV",
		"BW",
		"BY",
		"BZ",
		"CA",
		"CD",
		"CF",
		"CG",
		"CH",
		"CI",
		"CK",
		"CL",
		"CM",
		"CN",
		"CO",
		"CR",
		"CV",
		"CW",
		"DJ",
		"DM",
		"DO",
		"DZ",
		"EC",
		"EG",
		"EH",
		"ER",
		"ET",
		"FJ",
		"FK",
		"FO",
		"GA",
		"GB",
		"GD",
		"GE",
		"GF",
		"GG",
		"GH",
		"GI",
		"GL",
		"GM",
		"GN",
		"GP",
		"GQ",
		"GS",
		"GT",
		"GU",
		"GW",
		"GY",
		"HK",
		"HN",
		"HT",
		"ID",
		"IL",
		"IM",
		"IN",
		"IO",
		"IQ",
		"IS",
		"JE",
		"JM",
		"JO",
		"JP",
		"KE",
		"KG",
		"KH",
		"KI",
		"KM",
		"KN",
		"KR",
		"KW",
		"KY",
		"KZ",
		"LA",
		"LB",
		"LC",
		"LI",
		"LK",
		"LR",
		"LS",
		"LY",
		"MA",
		"MC",
		"MD",
		"ME",
		"MF",
		"MG",
		"MK",
		"ML",
		"MM",
		"MN",
		"MO",
		"MQ",
		"MR",
		"MS",
		"MU",
		"MV",
		"MW",
		"MX",
		"MY",
		"MZ",
		"NA",
		"NC",
		"NE",
		"NG",
		"NI",
		"NO",
		"NP",
		"NR",
		"NU",
		"NZ",
		"OM",
		"PA",
		"PE",
		"PF",
		"PG",
		"PH",
		"PK",
		"PM",
		"PN",
		"PR",
		"PS",
		"PY",
		"QA",
		"RE",
		"RS",
		"RU",
		"RW",
		"SA",
		"SB",
		"SC",
		"SD",
		"SG",
		"SH",
		"SJ",
		"SL",
		"SM",
		"SN",
		"SO",
		"SR",
		"SS",
		"ST",
		"SV",
		"SX",
		"SZ",
		"TA",
		"TC",
		"TD",
		"TF",
		"TG",
		"TH",
		"TJ",
		"TK",
		"TL",
		"TM",
		"TN",
		"TO",
		"TR",
		"TT",
		"TV",
		"TW",
		"TZ",
		"UA",
		"UG",
		"US",
		"UY",
		"UZ",
		"VA",
		"VC",
		"VE",
		"VG",
		"VN",
		"VU",
		"WF",
		"WS",
		"XK",
		"YE",
		"YT",
		"ZA",
		"ZM",
		"ZW"
	];
	// sheet/main.js
	var STRIPE_VERSION = "2026-11-18.endive";
	var SHOP = "teemasher";
	var STATUSES = [
		"To print",
		"Printed",
		"Sent",
		"Refunded"
	];
	var HEADERS = [
		"Order",
		"Paid",
		"Status",
		"Size",
		"Colour",
		"Front upper",
		"Front center",
		"Front bottom",
		"Back upper",
		"Back center",
		"Back bottom",
		"Name",
		"Address",
		"Country",
		"Email",
		"Total",
		"Shipping",
		"Credits",
		"Stripe",
		"Mode"
	];
	var OrderError = class extends Error {};
	var StripeError = class extends Error {
		constructor(status, message) {
			super(`Stripe ${status}: ${message}`);
			this.status = status;
		}
	};
	var has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
	var isLive = (key) => /^(sk|rk)_live_/.test(key || "");
	function formOf(obj, prefix = "", out = []) {
		for (const k of Object.keys(obj)) {
			const v = obj[k];
			if (v == null) continue;
			const key = prefix ? `${prefix}[${k}]` : k;
			if (typeof v === "object") formOf(v, key, out);
			else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
		}
		return out.join("&");
	}
	/**
	* An order from the page, checked against the shop's list (designs.json):
	* { front: { upper, center, bottom } (design ids, null for empty), back
	* (the same, or null), colour, size, region, credits, gift }. Returns the
	* designs, the colour and size, and the quote. Throws OrderError.
	*/
	function checkOrder(o, list) {
		let cat;
		try {
			cat = readList(list);
		} catch {
			throw new OrderError("The shop's designs could not load. Nothing was charged. Try again in a minute.");
		}
		if (!o || typeof o !== "object") throw new OrderError("No order came through.");
		const colour = COLOURS.find((c) => c.id === o.colour);
		const size = SIZES.find((s) => s.id === o.size);
		if (!colour) throw new OrderError("Pick a colour for the tee.");
		if (!size) throw new OrderError("Pick a size.");
		if (typeof o.region !== "string" || !has(REGIONS, o.region)) throw new OrderError("Pick where the tee goes.");
		const byId = new Map(cat.designs.map((d) => [d.id, d]));
		const changed = () => new OrderError("The designs have changed since this page loaded. Reload the page to see them.");
		const sideOf = (slots) => {
			if (!slots || typeof slots !== "object") throw changed();
			const out = {};
			for (const s of SLOTS) {
				const id = has(slots, s) ? slots[s] : null;
				const row = cat.rows[s];
				if (id === null) {
					if (row && !row.blank) throw changed();
					out[s] = null;
				} else {
					if (typeof id !== "string" || !row || !row.ids.includes(id)) throw changed();
					out[s] = byId.get(id);
				}
			}
			return out;
		};
		const front = sideOf(o.front);
		const back = o.back ? sideOf(o.back) : null;
		const credits = Number.isInteger(o.credits) && o.credits > 0 ? o.credits : 0;
		const q = quote({
			parts: front,
			back,
			colour: colour.name,
			region: o.region,
			credits,
			gift: o.gift === true
		});
		if (!q.ok) throw new OrderError(q.problems[0]);
		return {
			front,
			back,
			colour,
			size,
			region: o.region,
			q
		};
	}
	var idsOf = (side) => side ? SLOTS.map((s) => {
		var _side$s$id, _side$s;
		return (_side$s$id = (_side$s = side[s]) === null || _side$s === void 0 ? void 0 : _side$s.id) !== null && _side$s$id !== void 0 ? _side$s$id : "";
	}).join("|") : "";
	var namesOf = (side) => side ? SLOTS.map((s) => {
		var _side$s$name, _side$s2;
		return ((_side$s$name = (_side$s2 = side[s]) === null || _side$s2 === void 0 ? void 0 : _side$s2.name) !== null && _side$s$name !== void 0 ? _side$s$name : "").replace(/\|/g, "/").slice(0, 100);
	}).join("|") : "";
	/**
	* Stripe's payment page for a checked order (Checkout Session parameters).
	* `back`: the game's address, where the buyer returns. Free pieces (credits,
	* a gift) are lines at €0, so Stripe's total is the quote's.
	*/
	function sessionParams(c, back) {
		const { q } = c;
		const item = (name, cents, description) => ({
			quantity: 1,
			price_data: {
				currency: "eur",
				unit_amount: cents,
				product_data: {
					name,
					description: description || null
				}
			}
		});
		const items = [];
		const garment = q.lines.find((l) => l.kind === "garment");
		items.push(item(`T-shirt · ${c.colour.name} · ${c.size.id}`, garment.cents, "100% organic cotton, made in the EU. Printed to order."));
		for (const l of q.lines) {
			if (l.kind !== "part") continue;
			const where = q.hasBack ? `${l.side === "back" ? "Back" : "Front"} ${SLOT_NAMES[l.part].toLowerCase()}` : SLOT_NAMES[l.part];
			items.push(item(`${where} · ${l.label}${l.free ? " (free)" : ""}`, l.free ? 0 : l.cents, l.artist ? `by ${l.artist}` : null));
		}
		const ship = q.lines.find((l) => l.kind === "shipping");
		const sum = items.reduce((t, i) => t + i.price_data.unit_amount, 0) + ship.cents;
		if (sum !== q.total) throw new Error(`the payment's lines (${sum}) aren't the quote's total (${q.total})`);
		const meta = {
			shop: SHOP,
			size: c.size.id,
			colour: c.colour.id,
			region: c.region,
			front: idsOf(c.front),
			front_names: namesOf(c.front),
			back: idsOf(c.back),
			back_names: namesOf(c.back),
			credits: String(q.creditsUsed),
			gift: q.giftUsed ? "1" : "0",
			total: String(q.total)
		};
		for (const k of Object.keys(meta)) if (meta[k] === "") delete meta[k];
		const join = back.includes("?") ? "&" : "?";
		return {
			mode: "payment",
			submit_type: "pay",
			success_url: `${back}${join}paid={CHECKOUT_SESSION_ID}`,
			cancel_url: `${back}${join}unpaid=1`,
			line_items: items,
			allowed_payment_method_types: ["card", "link"],
			shipping_address_collection: { allowed_countries: c.region === "eu" ? EU : WORLD },
			shipping_options: [{ shipping_rate_data: {
				type: "fixed_amount",
				display_name: ship.label,
				fixed_amount: {
					amount: ship.cents,
					currency: "eur"
				}
			} }],
			metadata: meta,
			payment_intent_data: {
				description: `TeeMasher 3000 · ${c.colour.name} · ${c.size.id} · ${items.length - 1} ${items.length === 2 ? "piece" : "pieces"}`,
				metadata: meta
			}
		};
	}
	var siteOf = (back, env) => env.sites.find((s) => typeof back === "string" && back.startsWith(s));
	/**
	* { do: 'checkout', order, back } → { url, id }: Stripe's payment page.
	* `back` (the page's address) must be one of the shop's sites; the buyer
	* returns to that site's own address, whatever else `back` says.
	*/
	function checkout(req, env) {
		const site = siteOf(req.back, env);
		if (!site) throw new OrderError("This page can't order from this shop.");
		const c = checkOrder(req.order, env.list(site));
		if (isLive(env.key) && (c.q.creditsUsed || c.q.giftUsed)) throw new OrderError("Credits and gifts can't be used in the shop yet.");
		const s = env.stripe("post", "/v1/checkout/sessions", sessionParams(c, site));
		return {
			url: s.url,
			id: s.id
		};
	}
	/** { do: 'paid', session } → { paid, order } once Stripe has the money. */
	function paid(req, env) {
		var _s$metadata;
		const id = typeof req.session === "string" ? req.session : "";
		if (!/^cs_(test|live)_\w+$/.test(id)) throw new OrderError("No such payment.");
		const s = env.stripe("get", `/v1/checkout/sessions/${id}`);
		if (((_s$metadata = s.metadata) === null || _s$metadata === void 0 ? void 0 : _s$metadata.shop) !== "teemasher") throw new OrderError("No such payment.");
		if (s.payment_status !== "paid") return {
			paid: false,
			status: s.status
		};
		return {
			paid: true,
			order: record(s, env).order
		};
	}
	var sideNames = (m, k) => {
		var _m$k, _m;
		const ids = ((_m$k = m[k]) !== null && _m$k !== void 0 ? _m$k : "").split("|");
		const names = ((_m = m[`${k}_names`]) !== null && _m !== void 0 ? _m : "").split("|");
		return SLOTS.map((s, i) => ids[i] ? names[i] || ids[i] : "");
	};
	function rowOf(s, number, env) {
		var _s$metadata2, _ref, _s$collected_informat, _s$collected_informat2, _ref2, _ship$address, _s$customer_details, _m$size, _ref3, _COLOURS$find$name, _COLOURS$find, _ref4, _ship$name, _s$customer_details2, _a$country, _s$customer_details$e, _s$customer_details3, _s$amount_total, _m$region;
		const m = (_s$metadata2 = s.metadata) !== null && _s$metadata2 !== void 0 ? _s$metadata2 : {};
		const ship = (_ref = (_s$collected_informat = (_s$collected_informat2 = s.collected_information) === null || _s$collected_informat2 === void 0 ? void 0 : _s$collected_informat2.shipping_details) !== null && _s$collected_informat !== void 0 ? _s$collected_informat : s.shipping_details) !== null && _ref !== void 0 ? _ref : null;
		const a = (_ref2 = (_ship$address = ship === null || ship === void 0 ? void 0 : ship.address) !== null && _ship$address !== void 0 ? _ship$address : (_s$customer_details = s.customer_details) === null || _s$customer_details === void 0 ? void 0 : _s$customer_details.address) !== null && _ref2 !== void 0 ? _ref2 : {};
		const credits = Number(m.credits) || 0;
		return {
			order: `TM-${String(number).padStart(4, "0")}`,
			paid: env.format(env.now()),
			status: STATUSES[0],
			size: (_m$size = m.size) !== null && _m$size !== void 0 ? _m$size : "",
			colour: (_ref3 = (_COLOURS$find$name = (_COLOURS$find = COLOURS.find((c) => c.id === m.colour)) === null || _COLOURS$find === void 0 ? void 0 : _COLOURS$find.name) !== null && _COLOURS$find$name !== void 0 ? _COLOURS$find$name : m.colour) !== null && _ref3 !== void 0 ? _ref3 : "",
			front: sideNames(m, "front"),
			back: m.back ? sideNames(m, "back") : [
				"",
				"",
				""
			],
			name: (_ref4 = (_ship$name = ship === null || ship === void 0 ? void 0 : ship.name) !== null && _ship$name !== void 0 ? _ship$name : (_s$customer_details2 = s.customer_details) === null || _s$customer_details2 === void 0 ? void 0 : _s$customer_details2.name) !== null && _ref4 !== void 0 ? _ref4 : "",
			address: [
				a.line1,
				a.line2,
				[a.postal_code, a.city].filter(Boolean).join(" "),
				a.state
			].filter(Boolean).join("\n"),
			country: (_a$country = a.country) !== null && _a$country !== void 0 ? _a$country : "",
			email: (_s$customer_details$e = (_s$customer_details3 = s.customer_details) === null || _s$customer_details3 === void 0 ? void 0 : _s$customer_details3.email) !== null && _s$customer_details$e !== void 0 ? _s$customer_details$e : "",
			total: euro((_s$amount_total = s.amount_total) !== null && _s$amount_total !== void 0 ? _s$amount_total : 0),
			shipping: has(REGIONS, m.region || "") ? REGIONS[m.region].name : (_m$region = m.region) !== null && _m$region !== void 0 ? _m$region : "",
			credits: [credits ? credits === 1 ? "1 credit" : `${credits} credits` : "", m.gift === "1" ? "a gift" : ""].filter(Boolean).join(", "),
			stripe: s.id,
			mode: s.livemode ? "live" : "test"
		};
	}
	var valuesOf = (r) => [
		r.order,
		r.paid,
		r.status,
		r.size,
		r.colour,
		...r.front,
		...r.back,
		r.name,
		r.address,
		r.country,
		r.email,
		r.total,
		r.shipping,
		r.credits,
		r.stripe,
		r.mode
	];
	function slipOf(r, sheetUrl = "") {
		const hasBack = r.back.some(Boolean);
		const pieces = [...r.front, ...r.back].filter(Boolean).length;
		const side = (names) => SLOTS.map((s, i) => `  ${SLOT_NAMES[s]}: ${names[i] || "(empty)"}`).join("\n");
		const lines = [
			`New paid order ${r.order}, ${r.paid}.${r.mode === "test" ? " A TEST payment: don't print it." : ""}`,
			"",
			"PRINT",
			`T-shirt: ${r.colour}, size ${r.size}`,
			hasBack ? "Front" : "Front (no back)",
			side(r.front),
			...hasBack ? ["Back", side(r.back)] : [],
			"",
			"SEND TO",
			r.name,
			r.address,
			r.country,
			"",
			`Buyer's email: ${r.email}`,
			`Paid: ${r.total}, shipping ${r.shipping}${r.credits ? `, used ${r.credits}` : ""}`,
			`Stripe: ${r.stripe}`,
			...sheetUrl ? ["", `The order sheet: ${sheetUrl}`] : []
		];
		return {
			subject: `${r.mode === "test" ? "[TEST] " : ""}Order ${r.order}: ${r.size} · ${r.colour} · ${pieces} ${pieces === 1 ? "piece" : "pieces"}${hasBack ? ", front and back" : ""}`,
			text: `${lines.join("\n")}\n`
		};
	}
	/**
	* Writes a paid payment into the sheet and emails the slip, once: a second
	* call for the same payment gives back its order number. Returns { order,
	* fresh }.
	*/
	function record(s, env) {
		return env.withLock(() => {
			const had = env.orders.find(s.id);
			if (had) return {
				order: had,
				fresh: false
			};
			const r = rowOf(s, env.nextNumber(), env);
			env.orders.add(r);
			try {
				const slip = slipOf(r, env.sheetUrl);
				env.mail(slip.subject, slip.text);
			} catch (err) {
				var _env$log;
				(_env$log = env.log) === null || _env$log === void 0 || _env$log.call(env, err);
			}
			return {
				order: r.order,
				fresh: true
			};
		});
	}
	/**
	* Every few minutes: payments of the last few days that went through but
	* aren't in the sheet (the buyer closed the page before coming back, or the
	* payment took time). Returns how many it wrote.
	*/
	function checkRecent$1(env, { days = 3 } = {}) {
		const since = Math.floor(env.now() / 1e3) - days * 86400;
		let after = null;
		let fresh = 0;
		for (let page = 0; page < 20; page++) {
			const res = env.stripe("get", "/v1/checkout/sessions", {
				status: "complete",
				created: { gte: since },
				limit: 100,
				starting_after: after
			});
			for (const s of res.data) {
				var _s$metadata3;
				if (((_s$metadata3 = s.metadata) === null || _s$metadata3 === void 0 ? void 0 : _s$metadata3.shop) === "teemasher" && s.payment_status === "paid" && record(s, env).fresh) fresh++;
			}
			if (!res.has_more || !res.data.length) break;
			after = res.data[res.data.length - 1].id;
		}
		return fresh;
	}
	/** A request from the page (its body as text) → the answer. */
	function handle(body, env) {
		let req = null;
		try {
			req = JSON.parse(body);
			if ((req === null || req === void 0 ? void 0 : req.do) === "checkout") return checkout(req, env);
			if ((req === null || req === void 0 ? void 0 : req.do) === "paid") return paid(req, env);
			return { error: "The shop didn't understand that." };
		} catch (err) {
			var _env$log2;
			if (err instanceof OrderError) return { error: err.message };
			(_env$log2 = env.log) === null || _env$log2 === void 0 || _env$log2.call(env, err);
			return { error: (req === null || req === void 0 ? void 0 : req.do) === "paid" ? "The shop couldn't check the payment just now. Reload the page in a minute." : "The shop had a problem. Nothing was charged. Try again in a minute." };
		}
	}
	// sheet/apps-script.js
	var props = () => PropertiesService.getScriptProperties();
	var book = () => {
		const id = props().getProperty("SHEET_ID");
		return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
	};
	function ordersSheet() {
		const ss = book();
		let sh = ss.getSheetByName("Orders");
		if (!sh) sh = ss.insertSheet("Orders", 0);
		if (sh.getLastRow() === 0) {
			sh.appendRow(HEADERS);
			sh.setFrozenRows(1);
			sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
			const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
			sh.getRange(2, HEADERS.indexOf("Status") + 1, Math.max(1, sh.getMaxRows() - 1), 1).setDataValidation(rule);
		}
		return sh;
	}
	function envOf() {
		const p = props();
		const key = (p.getProperty("STRIPE_SECRET_KEY") || "").trim();
		return {
			key,
			sites: (p.getProperty("SITES") || "https://johnytrip.github.io/teemasher3000/").split(",").map((s) => s.trim()).filter(Boolean),
			stripe(method, path, params) {
				var _body$error;
				if (!key) throw new Error("No Stripe key: add STRIPE_SECRET_KEY in Project Settings → Script Properties.");
				const q = params ? formOf(params) : "";
				const get = method === "get";
				const r = UrlFetchApp.fetch(`https://api.stripe.com${path}${get && q ? `?${q}` : ""}`, {
					method,
					muteHttpExceptions: true,
					headers: {
						Authorization: `Bearer ${key}`,
						"Stripe-Version": STRIPE_VERSION
					},
					...get ? {} : {
						contentType: "application/x-www-form-urlencoded",
						payload: q
					}
				});
				const text = r.getContentText();
				const body = text ? JSON.parse(text) : {};
				if (r.getResponseCode() >= 300) throw new StripeError(r.getResponseCode(), ((_body$error = body.error) === null || _body$error === void 0 ? void 0 : _body$error.message) || text);
				return body;
			},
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
					const col = HEADERS.indexOf("Stripe") + 1;
					const ids = sh.getRange(2, col, last - 1, 1).getValues();
					for (let i = 0; i < ids.length; i++) if (ids[i][0] === id) return String(sh.getRange(i + 2, 1).getValue());
					return null;
				},
				add(row) {
					ordersSheet().appendRow(valuesOf(row));
				}
			},
			nextNumber() {
				const n = Number(p.getProperty("NEXT_ORDER")) || 1;
				p.setProperty("NEXT_ORDER", String(n + 1));
				return n;
			},
			mail(subject, text) {
				MailApp.sendEmail((p.getProperty("ORDERS_EMAIL") || Session.getEffectiveUser().getEmail()).trim(), subject, text);
			},
			withLock(fn) {
				const lock = LockService.getScriptLock();
				lock.waitLock(3e4);
				try {
					return fn();
				} finally {
					lock.releaseLock();
				}
			},
			now: () => Date.now(),
			format: (ms) => Utilities.formatDate(new Date(ms), Session.getScriptTimeZone(), "d MMMM yyyy, HH:mm"),
			get sheetUrl() {
				return book().getUrl();
			},
			log: (err) => console.error(err && err.stack ? err.stack : String(err))
		};
	}
	function doPost(e) {
		const out = handle(e && e.postData ? e.postData.contents : "", envOf());
		return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
	}
	function doGet() {
		const key = (props().getProperty("STRIPE_SECRET_KEY") || "").trim();
		const out = {
			shop: "TeeMasher 3000 order sheet",
			stripe: key ? isLive(key) ? "live" : "test" : "no key yet"
		};
		return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
	}
	function checkRecent() {
		const n = checkRecent$1(envOf());
		if (n) console.log(`Wrote ${n} order${n === 1 ? "" : "s"} the page hadn't reported.`);
	}
	function setup() {
		const ss = SpreadsheetApp.getActiveSpreadsheet();
		props().setProperty("SHEET_ID", ss.getId());
		ordersSheet();
		if (!ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === "checkRecent")) ScriptApp.newTrigger("checkRecent").timeBased().everyMinutes(10).create();
		const env = envOf();
		if (!env.key) {
			console.log("The Orders tab is ready. Now add STRIPE_SECRET_KEY in Project Settings → Script Properties, and run setup again.");
			return;
		}
		env.stripe("get", "/v1/checkout/sessions", { limit: 1 });
		console.log(`Ready: Stripe ${isLive(env.key) ? "LIVE" : "test"} mode. Order slips go to ${props().getProperty("ORDERS_EMAIL") || Session.getEffectiveUser().getEmail()}. Next: Deploy → New deployment → Web app.`);
	}
	exports.checkRecent = checkRecent;
	exports.doGet = doGet;
	exports.doPost = doPost;
	exports.setup = setup;
	return exports;
})({});

// The functions Google calls by name.
function doPost(e) { return TeeMasher.doPost(e); }
function doGet(e) { return TeeMasher.doGet(e); }
function setup() { return TeeMasher.setup(); }
function checkRecent() { return TeeMasher.checkRecent(); }
