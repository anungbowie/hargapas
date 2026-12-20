import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// \0rolldown/runtime.js
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJSMin = (cb, mod) => () => (mod || (cb((mod = { exports: {} }).exports, mod, mod.exports), cb = null), mod.exports);
var __copyProps = (to, from, except, desc) => {
	if (from && typeof from === "object" || typeof from === "function") {
		for (let key of __getOwnPropNames(from)) if (!__hasOwnProp.call(to, key) && key !== except) {
			desc = __getOwnPropDesc(from, key);
			__defProp(to, key, {
				get: desc && desc.get && !desc.configurable ? desc.get : () => from[key],
				enumerable: !desc || desc.enumerable
			});
		}
	}
	return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", {
	value: mod,
	enumerable: true
}) : target, mod));
// audit/recompute.mjs
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gcd = (a, b) => {
	a = a < 0n ? -a : a;
	b = b < 0n ? -b : b;
	while (b) [a, b] = [b, a % b];
	return a;
};
const q = class Q {
	constructor(n, d = 1n) {
		if (d === 0n) throw new Error("div0");
		if (d < 0n) {
			n = -n;
			d = -d;
		}
		const g = gcd(n, d) || 1n;
		this.n = n / g;
		this.d = d / g;
	}
	static of(x) {
		if (x instanceof Q) return x;
		if (typeof x === "bigint") return new Q(x);
		const s = String(x);
		if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error("bad num " + s);
		const [i, f = ""] = s.replace("-", "").split(".");
		const n = BigInt(i + f) * (s.startsWith("-") ? -1n : 1n);
		return new Q(n, 10n ** BigInt(f.length));
	}
	add(o) {
		o = Q.of(o);
		return new Q(this.n * o.d + o.n * this.d, this.d * o.d);
	}
	sub(o) {
		o = Q.of(o);
		return new Q(this.n * o.d - o.n * this.d, this.d * o.d);
	}
	mul(o) {
		o = Q.of(o);
		return new Q(this.n * o.n, this.d * o.d);
	}
	div(o) {
		o = Q.of(o);
		return new Q(this.n * o.d, this.d * o.n);
	}
	ceil() {
		const q = this.n / this.d;
		return this.n % this.d !== 0n && this.n > 0n ? q + 1n : q;
	}
	roundHalfUp() {
		this.mul(2);
		const q = this.n / this.d;
		const r = this.sub(new Q(q));
		return r.mul(2).n >= r.mul(2).d ? q + 1n : q;
	}
	num() {
		return Number(this.n) / Number(this.d);
	}
	sign() {
		return this.n === 0n ? 0 : this.n > 0n ? 1 : -1;
	}
}.of;
const pct = (bp) => q(bp).div(1e4);
const UNIT = {
	gr: ["m", 1],
	kg: ["m", 1e3],
	ml: ["v", 1],
	liter: ["v", 1e3],
	pcs: ["n", 1],
	cm: ["l", 1],
	meter: ["l", 100],
	jam: ["t", 1]
};
function conv(qty, from, to) {
	if (UNIT[from][0] !== UNIT[to][0]) return null;
	return q(qty).mul(UNIT[from][1]).div(UNIT[to][1]);
}
/** HPP per unit sesuai spesifikasi: bahan x (1+susut) / yield + tenaga + kemasan + lain + setup + mesin + overhead. */
function hpp(s) {
	const y = q(s.batchYield);
	let mat = q(0);
	for (const m of s.materials) mat = mat.add(conv(m.qty, m.qtyUnit, m.priceUnit).mul(m.price).mul(q(1).add(pct(m.wasteBp))));
	mat = mat.div(y);
	let labor = q(0), hoursPerUnit = q(0);
	if (s.labor.mode === "perUnit") labor = q(s.labor.perUnit);
	else {
		labor = q(s.labor.hours).mul(s.labor.rate).div(y);
		hoursPerUnit = q(s.labor.hours).div(y);
	}
	const pack = q(s.packaging ?? 0);
	let other = q(0);
	for (const c of s.other ?? []) other = other.add(c.per === "unit" ? q(c.amount) : q(c.amount).div(y));
	const setup = s.setup ? q(s.setup.cost).div(s.setup.qty) : q(0);
	const machine = s.machine ? q(s.machine.hours).mul(s.machine.rate).div(y) : q(0);
	let oh = q(0);
	if (s.overhead) {
		if (s.overhead.method === "perUnit") oh = q(s.overhead.monthly).div(s.overhead.units);
		else oh = q(s.overhead.monthly).div(s.overhead.hours).mul(hoursPerUnit);
	}
	if (s.overheadPerUnit) oh = q(s.overheadPerUnit);
	const total = mat.add(labor).add(pack).add(other).add(setup).add(machine).add(oh);
	return {
		exact: total,
		rp: total.roundHalfUp(),
		parts: {
			mat: mat.num(),
			labor: labor.num(),
			pack: pack.num(),
			other: other.num(),
			setup: setup.num(),
			machine: machine.num(),
			oh: oh.num()
		}
	};
}
function roundMode(p, mode) {
	p = BigInt(p);
	const ceilTo = (k) => (p + k - 1n) / k * k;
	if (mode === "r500") return ceilTo(500n);
	if (mode === "r1000") return ceilTo(1000n);
	if (mode === "psych") {
		let base = p / 1000n * 1000n + 900n;
		if (base < p) base += 1000n;
		return base;
	}
	return p;
}
/** Target margin setara untuk channel. markup m -> m/(1+m) (dibulatkan ke bp, half-up, seperti spesifikasi bp integer). */
function targetMarginBp(pricing) {
	if (pricing.method === "margin") return { bp: pricing.value };
	if (pricing.method === "markup") {
		const m = pct(pricing.value);
		return { bp: Number(m.div(q(1).add(m)).mul(1e4).roundHalfUp()) };
	}
	return { profit: pricing.value };
}
function basePrice(hppRp, pricing) {
	if (pricing.method === "margin") {
		if (pricing.value >= 1e4) return null;
		return q(hppRp).div(q(1).sub(pct(pricing.value))).ceil();
	}
	if (pricing.method === "markup") return q(hppRp).mul(q(1).add(pct(pricing.value))).ceil();
	return BigInt(hppRp) + BigInt(pricing.value);
}
function channel(hppRp, ch, taxBp, pricing, rounding, ppnBp = 0) {
	const t = targetMarginBp(pricing);
	const cutsBp = ch.feeBp + ch.voucherBp + ch.discountBp + taxBp;
	const denomBp = 1e4 - cutsBp - (t.bp ?? 0);
	if (denomBp <= 0) return { error: `penyebut ${denomBp} bp <= 0` };
	const fixed = q(ch.serviceFeeRp ?? 0).add(ch.shippingRp ?? 0);
	const raw = q(hppRp).add(fixed).add(t.profit ?? 0).div(pct(denomBp)).ceil();
	const rounded = roundMode(raw, rounding);
	const P = q(rounded);
	const cuts = P.mul(pct(cutsBp)).add(fixed);
	const profit = P.sub(cuts).sub(hppRp);
	const margin = profit.div(P);
	const Praw = q(raw);
	const profitRaw = Praw.sub(Praw.mul(pct(cutsBp)).add(fixed)).sub(hppRp);
	return {
		raw: Number(raw),
		rounded: Number(rounded),
		net: Number(P.sub(cuts).roundHalfUp()),
		profitExact: profit.num(),
		marginPct: margin.num() * 100,
		marginRawPct: profitRaw.div(Praw).num() * 100,
		targetMarginPct: t.bp !== void 0 ? t.bp / 100 : null,
		marginOk: t.bp !== void 0 ? margin.sub(pct(t.bp)).sign() >= 0 : profit.sub(t.profit).sign() >= 0,
		withPpn: ppnBp ? Number(P.mul(q(1).add(pct(ppnBp))).ceil()) : null
	};
}
const NONE = {
	feeBp: 0,
	voucherBp: 0,
	discountBp: 0,
	serviceFeeRp: 0
};
const SCENARIOS = [
	{
		id: "S1-kue",
		title: "Kue: bahan 8.000 susut 5%, tenaga 2.000, kemasan 1.500, overhead 1.000/unit, margin 40%",
		input: {
			batchYield: 1,
			materials: [{
				qty: 1,
				qtyUnit: "pcs",
				priceUnit: "pcs",
				price: 8e3,
				wasteBp: 500
			}],
			labor: {
				mode: "perUnit",
				perUnit: 2e3
			},
			packaging: 1500,
			overheadPerUnit: 1e3
		},
		pricing: {
			method: "margin",
			value: 4e3
		},
		rounding: "none",
		taxBp: 0,
		channels: {
			offline: NONE,
			shopee: {
				feeBp: 800,
				voucherBp: 200,
				discountBp: 0,
				serviceFeeRp: 0
			}
		},
		expect: {
			hpp: 12900,
			price: 21500,
			ch: { shopee: 25800 }
		}
	},
	{
		id: "S2-kaos",
		title: "Kaos: kain 1,2 m @45.000 susut 10%, jahit 15.000, setup 150.000/50, margin 40%, reseller -20%",
		input: {
			batchYield: 1,
			materials: [{
				qty: 1.2,
				qtyUnit: "meter",
				priceUnit: "meter",
				price: 45e3,
				wasteBp: 1e3
			}],
			labor: {
				mode: "perUnit",
				perUnit: 15e3
			},
			packaging: 0,
			setup: {
				cost: 15e4,
				qty: 50
			}
		},
		pricing: {
			method: "margin",
			value: 4e3
		},
		rounding: "none",
		taxBp: 0,
		resellerBp: 2e3,
		channels: { offline: NONE },
		expect: {
			hpp: 77400,
			price: 129e3,
			reseller: 103200
		}
	},
	{
		id: "S3-rajut-jam",
		title: "Rajut: yield 4/batch, benang 120 gr @120.000/kg susut 5%, 3 jam x 20.000, kemasan 1.000, overhead per jam 1.750.000/200 jam, margin 35%, bulat 1.000",
		input: {
			batchYield: 4,
			materials: [{
				qty: 120,
				qtyUnit: "gr",
				priceUnit: "kg",
				price: 12e4,
				wasteBp: 500
			}],
			labor: {
				mode: "hourly",
				hours: 3,
				rate: 2e4
			},
			packaging: 1e3,
			overhead: {
				method: "perHour",
				monthly: 175e4,
				hours: 200
			}
		},
		pricing: {
			method: "margin",
			value: 3500
		},
		rounding: "r1000",
		taxBp: 0,
		channels: { offline: NONE },
		expect: { hpp: 26343 }
	},
	{
		id: "S4-marketplace-pph",
		title: "Marketplace: HPP 50.000, fee 6,5% + voucher 2% + Rp1.000/order, PPh 0,5%, margin 30%, psikologis, PPN 11%",
		input: {
			batchYield: 1,
			materials: [{
				qty: 1,
				qtyUnit: "pcs",
				priceUnit: "pcs",
				price: 5e4,
				wasteBp: 0
			}],
			labor: {
				mode: "perUnit",
				perUnit: 0
			}
		},
		pricing: {
			method: "margin",
			value: 3e3
		},
		rounding: "psych",
		taxBp: 50,
		ppnBp: 1100,
		channels: { tokotiktok: {
			feeBp: 650,
			voucherBp: 200,
			discountBp: 0,
			serviceFeeRp: 1e3
		} },
		expect: {
			hpp: 5e4,
			ch: { tokotiktok: 83900 }
		}
	},
	{
		id: "S5-markup",
		title: "Markup 60%: HPP 30.000 -> 48.000; channel Shopee 8%+2%+Rp1.250 dengan margin setara 37,5%, bulat 500",
		input: {
			batchYield: 1,
			materials: [{
				qty: 1,
				qtyUnit: "pcs",
				priceUnit: "pcs",
				price: 2e4,
				wasteBp: 0
			}],
			labor: {
				mode: "perUnit",
				perUnit: 1e4
			}
		},
		pricing: {
			method: "markup",
			value: 6e3
		},
		rounding: "r500",
		taxBp: 0,
		channels: {
			offline: NONE,
			shopee: {
				feeBp: 800,
				voucherBp: 200,
				discountBp: 0,
				serviceFeeRp: 1250
			}
		},
		expect: {
			hpp: 3e4,
			price: 48e3,
			ch: { shopee: 6e4 }
		}
	},
	{
		id: "S6-laba-rp",
		title: "Target laba Rp 5.000, HPP 10.000, Shopee 8%+2%+Rp1.250 (target laba)",
		input: {
			batchYield: 1,
			materials: [{
				qty: 1,
				qtyUnit: "pcs",
				priceUnit: "pcs",
				price: 1e4,
				wasteBp: 0
			}],
			labor: {
				mode: "perUnit",
				perUnit: 0
			}
		},
		pricing: {
			method: "profit",
			value: 5e3
		},
		rounding: "none",
		taxBp: 0,
		channels: { shopee: {
			feeBp: 800,
			voucherBp: 200,
			discountBp: 0,
			serviceFeeRp: 1250
		} },
		expect: {
			hpp: 1e4,
			price: 15e3,
			ch: { shopee: 18056 }
		}
	},
	{
		id: "S7-penyebut-nol",
		title: "Fee 30% + margin 70% => penyebut 0 => harus error",
		input: {
			batchYield: 1,
			materials: [{
				qty: 1,
				qtyUnit: "pcs",
				priceUnit: "pcs",
				price: 1e4,
				wasteBp: 0
			}],
			labor: {
				mode: "perUnit",
				perUnit: 0
			}
		},
		pricing: {
			method: "margin",
			value: 7e3
		},
		rounding: "none",
		taxBp: 0,
		channels: { mahal: {
			feeBp: 3e3,
			voucherBp: 0,
			discountBp: 0,
			serviceFeeRp: 0
		} },
		expect: {
			hpp: 1e4,
			chError: { mahal: true }
		}
	},
	{
		id: "S8-triliun",
		title: "Angka sangat besar: bahan Rp 1 triliun/pcs, margin 40%, bulat 1.000",
		input: {
			batchYield: 1,
			materials: [{
				qty: 1,
				qtyUnit: "pcs",
				priceUnit: "pcs",
				price: 1e12,
				wasteBp: 0
			}],
			labor: {
				mode: "perUnit",
				perUnit: 0
			}
		},
		pricing: {
			method: "margin",
			value: 4e3
		},
		rounding: "r1000",
		taxBp: 0,
		channels: { shopee: {
			feeBp: 800,
			voucherBp: 200,
			discountBp: 0,
			serviceFeeRp: 1250
		} },
		expect: { hpp: 1e12 }
	}
];
function run(s) {
	const h = hpp(s.input);
	const bp = basePrice(Number(h.rp), s.pricing);
	const price = bp === null ? null : Number(roundMode(bp, s.rounding));
	const out = {
		id: s.id,
		hpp: Number(h.rp),
		hppExact: h.exact.num(),
		parts: h.parts,
		rawPrice: bp === null ? null : Number(bp),
		price,
		channels: {}
	};
	if (s.resellerBp) out.reseller = Number(q(price).mul(q(1).sub(pct(s.resellerBp))).roundHalfUp());
	for (const [k, ch] of Object.entries(s.channels)) out.channels[k] = channel(Number(h.rp), ch, s.taxBp, s.pricing, s.rounding, s.ppnBp ?? 0);
	const fails = [];
	const e = s.expect;
	if (e.hpp !== void 0 && e.hpp !== out.hpp) fails.push(`hpp ${out.hpp} != ${e.hpp}`);
	if (e.price !== void 0 && e.price !== out.price) fails.push(`price ${out.price} != ${e.price}`);
	if (e.reseller !== void 0 && e.reseller !== out.reseller) fails.push(`reseller ${out.reseller} != ${e.reseller}`);
	for (const [k, v] of Object.entries(e.ch ?? {})) if (out.channels[k].rounded !== v) fails.push(`ch.${k} ${out.channels[k].rounded} != ${v}`);
	for (const k of Object.keys(e.chError ?? {})) if (!out.channels[k].error) fails.push(`ch.${k} harusnya error`);
	for (const [k, c] of Object.entries(out.channels)) if (!c.error && !c.marginOk) fails.push(`ch.${k} margin ${c.marginPct} < target`);
	out.expectOk = fails.length === 0;
	out.fails = fails;
	return out;
}
const ROUNDING_CASES = [
	[
		21150,
		"r500",
		21500
	],
	[
		21500,
		"r500",
		21500
	],
	[
		21150,
		"r1000",
		22e3
	],
	[
		21e3,
		"r1000",
		21e3
	],
	[
		21500,
		"psych",
		21900
	],
	[
		21900,
		"psych",
		21900
	],
	[
		21901,
		"psych",
		22900
	],
	[
		500,
		"psych",
		900
	],
	[
		1,
		"psych",
		900
	],
	[
		900,
		"psych",
		900
	],
	[
		901,
		"psych",
		1900
	],
	[
		1,
		"r500",
		500
	],
	[
		1,
		"none",
		1
	]
];
if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const results = SCENARIOS.map(run);
	const rounding = ROUNDING_CASES.map(([p, m, exp]) => ({
		p,
		m,
		exp,
		got: Number(roundMode(p, m))
	}));
	for (const r of results) {
		console.log(`${r.expectOk ? "OK  " : "FAIL"} ${r.id}: HPP ${r.hpp} (eksak ${r.hppExact}) harga ${r.price} ${r.reseller ? "reseller " + r.reseller : ""}`);
		for (const [k, c] of Object.entries(r.channels)) console.log(`      ${k}: ${c.error ?? `raw ${c.raw} -> ${c.rounded}, margin ${c.marginPct.toFixed(3)}% (sebelum bulat ${c.marginRawPct.toFixed(3)}%, target ${c.targetMarginPct}%)${c.withPpn ? ", +PPN " + c.withPpn : ""}`}`);
		if (r.fails.length) console.log("      " + r.fails.join("; "));
	}
	console.log("Pembulatan:", rounding.every((x) => x.got === x.exp) ? "semua OK" : rounding.filter((x) => x.got !== x.exp));
	fs.mkdirSync(path.join(__dirname, "..", "audit-artifacts"), { recursive: true });
	fs.writeFileSync(path.join(__dirname, "..", "audit-artifacts", "recompute.json"), JSON.stringify({
		results,
		rounding
	}, null, 2));
}
/*! decimal.js-light v2.5.1 https://github.com/MikeMcl/decimal.js-light/LICENCE */
// src/domain/money.ts
var import_decimal = /* @__PURE__ */ __toESM((/* @__PURE__ */ __commonJSMin(((exports, module, this$1) => {
	var define;
	(function(globalScope) {
		"use strict";
		var MAX_DIGITS = 1e9, Decimal = {
			precision: 20,
			rounding: 4,
			toExpNeg: -7,
			toExpPos: 21,
			LN10: "2.302585092994045684017991454684364207601101488628772976033327900967572609677352480235997205089598298341967784042286"
		}, external = true, decimalError = "[DecimalError] ", invalidArgument = decimalError + "Invalid argument: ", exponentOutOfRange = decimalError + "Exponent out of range: ", mathfloor = Math.floor, mathpow = Math.pow, isDecimal = /^(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i, ONE, BASE = 1e7, LOG_BASE = 7, MAX_SAFE_INTEGER = 0x1fffffffffffff, MAX_E = mathfloor(MAX_SAFE_INTEGER / LOG_BASE), P = {};
		P.absoluteValue = P.abs = function() {
			var x = new this.constructor(this);
			if (x.s) x.s = 1;
			return x;
		};
		P.comparedTo = P.cmp = function(y) {
			var i, j, xdL, ydL, x = this;
			y = new x.constructor(y);
			if (x.s !== y.s) return x.s || -y.s;
			if (x.e !== y.e) return x.e > y.e ^ x.s < 0 ? 1 : -1;
			xdL = x.d.length;
			ydL = y.d.length;
			for (i = 0, j = xdL < ydL ? xdL : ydL; i < j; ++i) if (x.d[i] !== y.d[i]) return x.d[i] > y.d[i] ^ x.s < 0 ? 1 : -1;
			return xdL === ydL ? 0 : xdL > ydL ^ x.s < 0 ? 1 : -1;
		};
		P.decimalPlaces = P.dp = function() {
			var x = this, w = x.d.length - 1, dp = (w - x.e) * LOG_BASE;
			w = x.d[w];
			if (w) for (; w % 10 == 0; w /= 10) dp--;
			return dp < 0 ? 0 : dp;
		};
		P.dividedBy = P.div = function(y) {
			return divide(this, new this.constructor(y));
		};
		P.dividedToIntegerBy = P.idiv = function(y) {
			var x = this, Ctor = x.constructor;
			return round(divide(x, new Ctor(y), 0, 1), Ctor.precision);
		};
		P.equals = P.eq = function(y) {
			return !this.cmp(y);
		};
		P.exponent = function() {
			return getBase10Exponent(this);
		};
		P.greaterThan = P.gt = function(y) {
			return this.cmp(y) > 0;
		};
		P.greaterThanOrEqualTo = P.gte = function(y) {
			return this.cmp(y) >= 0;
		};
		P.isInteger = P.isint = function() {
			return this.e > this.d.length - 2;
		};
		P.isNegative = P.isneg = function() {
			return this.s < 0;
		};
		P.isPositive = P.ispos = function() {
			return this.s > 0;
		};
		P.isZero = function() {
			return this.s === 0;
		};
		P.lessThan = P.lt = function(y) {
			return this.cmp(y) < 0;
		};
		P.lessThanOrEqualTo = P.lte = function(y) {
			return this.cmp(y) < 1;
		};
		P.logarithm = P.log = function(base) {
			var r, x = this, Ctor = x.constructor, pr = Ctor.precision, wpr = pr + 5;
			if (base === void 0) base = new Ctor(10);
			else {
				base = new Ctor(base);
				if (base.s < 1 || base.eq(ONE)) throw Error(decimalError + "NaN");
			}
			if (x.s < 1) throw Error(decimalError + (x.s ? "NaN" : "-Infinity"));
			if (x.eq(ONE)) return new Ctor(0);
			external = false;
			r = divide(ln(x, wpr), ln(base, wpr), wpr);
			external = true;
			return round(r, pr);
		};
		P.minus = P.sub = function(y) {
			var x = this;
			y = new x.constructor(y);
			return x.s == y.s ? subtract(x, y) : add(x, (y.s = -y.s, y));
		};
		P.modulo = P.mod = function(y) {
			var q, x = this, Ctor = x.constructor, pr = Ctor.precision;
			y = new Ctor(y);
			if (!y.s) throw Error(decimalError + "NaN");
			if (!x.s) return round(new Ctor(x), pr);
			external = false;
			q = divide(x, y, 0, 1).times(y);
			external = true;
			return x.minus(q);
		};
		P.naturalExponential = P.exp = function() {
			return exp(this);
		};
		P.naturalLogarithm = P.ln = function() {
			return ln(this);
		};
		P.negated = P.neg = function() {
			var x = new this.constructor(this);
			x.s = -x.s || 0;
			return x;
		};
		P.plus = P.add = function(y) {
			var x = this;
			y = new x.constructor(y);
			return x.s == y.s ? add(x, y) : subtract(x, (y.s = -y.s, y));
		};
		P.precision = P.sd = function(z) {
			var e, sd, w, x = this;
			if (z !== void 0 && z !== !!z && z !== 1 && z !== 0) throw Error(invalidArgument + z);
			e = getBase10Exponent(x) + 1;
			w = x.d.length - 1;
			sd = w * LOG_BASE + 1;
			w = x.d[w];
			if (w) {
				for (; w % 10 == 0; w /= 10) sd--;
				for (w = x.d[0]; w >= 10; w /= 10) sd++;
			}
			return z && e > sd ? e : sd;
		};
		P.squareRoot = P.sqrt = function() {
			var e, n, pr, r, s, t, wpr, x = this, Ctor = x.constructor;
			if (x.s < 1) {
				if (!x.s) return new Ctor(0);
				throw Error(decimalError + "NaN");
			}
			e = getBase10Exponent(x);
			external = false;
			s = Math.sqrt(+x);
			if (s == 0 || s == 1 / 0) {
				n = digitsToString(x.d);
				if ((n.length + e) % 2 == 0) n += "0";
				s = Math.sqrt(n);
				e = mathfloor((e + 1) / 2) - (e < 0 || e % 2);
				if (s == 1 / 0) n = "5e" + e;
				else {
					n = s.toExponential();
					n = n.slice(0, n.indexOf("e") + 1) + e;
				}
				r = new Ctor(n);
			} else r = new Ctor(s.toString());
			pr = Ctor.precision;
			s = wpr = pr + 3;
			for (;;) {
				t = r;
				r = t.plus(divide(x, t, wpr + 2)).times(.5);
				if (digitsToString(t.d).slice(0, wpr) === (n = digitsToString(r.d)).slice(0, wpr)) {
					n = n.slice(wpr - 3, wpr + 1);
					if (s == wpr && n == "4999") {
						round(t, pr + 1, 0);
						if (t.times(t).eq(x)) {
							r = t;
							break;
						}
					} else if (n != "9999") break;
					wpr += 4;
				}
			}
			external = true;
			return round(r, pr);
		};
		P.times = P.mul = function(y) {
			var carry, e, i, k, r, rL, t, xdL, ydL, x = this, Ctor = x.constructor, xd = x.d, yd = (y = new Ctor(y)).d;
			if (!x.s || !y.s) return new Ctor(0);
			y.s *= x.s;
			e = x.e + y.e;
			xdL = xd.length;
			ydL = yd.length;
			if (xdL < ydL) {
				r = xd;
				xd = yd;
				yd = r;
				rL = xdL;
				xdL = ydL;
				ydL = rL;
			}
			r = [];
			rL = xdL + ydL;
			for (i = rL; i--;) r.push(0);
			for (i = ydL; --i >= 0;) {
				carry = 0;
				for (k = xdL + i; k > i;) {
					t = r[k] + yd[i] * xd[k - i - 1] + carry;
					r[k--] = t % BASE | 0;
					carry = t / BASE | 0;
				}
				r[k] = (r[k] + carry) % BASE | 0;
			}
			for (; !r[--rL];) r.pop();
			if (carry) ++e;
			else r.shift();
			y.d = r;
			y.e = e;
			return external ? round(y, Ctor.precision) : y;
		};
		P.toDecimalPlaces = P.todp = function(dp, rm) {
			var x = this, Ctor = x.constructor;
			x = new Ctor(x);
			if (dp === void 0) return x;
			checkInt32(dp, 0, MAX_DIGITS);
			if (rm === void 0) rm = Ctor.rounding;
			else checkInt32(rm, 0, 8);
			return round(x, dp + getBase10Exponent(x) + 1, rm);
		};
		P.toExponential = function(dp, rm) {
			var str, x = this, Ctor = x.constructor;
			if (dp === void 0) str = toString(x, true);
			else {
				checkInt32(dp, 0, MAX_DIGITS);
				if (rm === void 0) rm = Ctor.rounding;
				else checkInt32(rm, 0, 8);
				x = round(new Ctor(x), dp + 1, rm);
				str = toString(x, true, dp + 1);
			}
			return str;
		};
		P.toFixed = function(dp, rm) {
			var str, y, x = this, Ctor = x.constructor;
			if (dp === void 0) return toString(x);
			checkInt32(dp, 0, MAX_DIGITS);
			if (rm === void 0) rm = Ctor.rounding;
			else checkInt32(rm, 0, 8);
			y = round(new Ctor(x), dp + getBase10Exponent(x) + 1, rm);
			str = toString(y.abs(), false, dp + getBase10Exponent(y) + 1);
			return x.isneg() && !x.isZero() ? "-" + str : str;
		};
		P.toInteger = P.toint = function() {
			var x = this, Ctor = x.constructor;
			return round(new Ctor(x), getBase10Exponent(x) + 1, Ctor.rounding);
		};
		P.toNumber = function() {
			return +this;
		};
		P.toPower = P.pow = function(y) {
			var e, k, pr, r, sign, yIsInt, x = this, Ctor = x.constructor, guard = 12, yn = +(y = new Ctor(y));
			if (!y.s) return new Ctor(ONE);
			x = new Ctor(x);
			if (!x.s) {
				if (y.s < 1) throw Error(decimalError + "Infinity");
				return x;
			}
			if (x.eq(ONE)) return x;
			pr = Ctor.precision;
			if (y.eq(ONE)) return round(x, pr);
			e = y.e;
			k = y.d.length - 1;
			yIsInt = e >= k;
			sign = x.s;
			if (!yIsInt) {
				if (sign < 0) throw Error(decimalError + "NaN");
			} else if ((k = yn < 0 ? -yn : yn) <= MAX_SAFE_INTEGER) {
				r = new Ctor(ONE);
				e = Math.ceil(pr / LOG_BASE + 4);
				external = false;
				for (;;) {
					if (k % 2) {
						r = r.times(x);
						truncate(r.d, e);
					}
					k = mathfloor(k / 2);
					if (k === 0) break;
					x = x.times(x);
					truncate(x.d, e);
				}
				external = true;
				return y.s < 0 ? new Ctor(ONE).div(r) : round(r, pr);
			}
			sign = sign < 0 && y.d[Math.max(e, k)] & 1 ? -1 : 1;
			x.s = 1;
			external = false;
			r = y.times(ln(x, pr + guard));
			external = true;
			r = exp(r);
			r.s = sign;
			return r;
		};
		P.toPrecision = function(sd, rm) {
			var e, str, x = this, Ctor = x.constructor;
			if (sd === void 0) {
				e = getBase10Exponent(x);
				str = toString(x, e <= Ctor.toExpNeg || e >= Ctor.toExpPos);
			} else {
				checkInt32(sd, 1, MAX_DIGITS);
				if (rm === void 0) rm = Ctor.rounding;
				else checkInt32(rm, 0, 8);
				x = round(new Ctor(x), sd, rm);
				e = getBase10Exponent(x);
				str = toString(x, sd <= e || e <= Ctor.toExpNeg, sd);
			}
			return str;
		};
		P.toSignificantDigits = P.tosd = function(sd, rm) {
			var x = this, Ctor = x.constructor;
			if (sd === void 0) {
				sd = Ctor.precision;
				rm = Ctor.rounding;
			} else {
				checkInt32(sd, 1, MAX_DIGITS);
				if (rm === void 0) rm = Ctor.rounding;
				else checkInt32(rm, 0, 8);
			}
			return round(new Ctor(x), sd, rm);
		};
		P.toString = P.valueOf = P.val = P.toJSON = function() {
			var x = this, e = getBase10Exponent(x), Ctor = x.constructor;
			return toString(x, e <= Ctor.toExpNeg || e >= Ctor.toExpPos);
		};
		function add(x, y) {
			var carry, d, e, i, k, len, xd, yd, Ctor = x.constructor, pr = Ctor.precision;
			if (!x.s || !y.s) {
				if (!y.s) y = new Ctor(x);
				return external ? round(y, pr) : y;
			}
			xd = x.d;
			yd = y.d;
			k = x.e;
			e = y.e;
			xd = xd.slice();
			i = k - e;
			if (i) {
				if (i < 0) {
					d = xd;
					i = -i;
					len = yd.length;
				} else {
					d = yd;
					e = k;
					len = xd.length;
				}
				k = Math.ceil(pr / LOG_BASE);
				len = k > len ? k + 1 : len + 1;
				if (i > len) {
					i = len;
					d.length = 1;
				}
				d.reverse();
				for (; i--;) d.push(0);
				d.reverse();
			}
			len = xd.length;
			i = yd.length;
			if (len - i < 0) {
				i = len;
				d = yd;
				yd = xd;
				xd = d;
			}
			for (carry = 0; i;) {
				carry = (xd[--i] = xd[i] + yd[i] + carry) / BASE | 0;
				xd[i] %= BASE;
			}
			if (carry) {
				xd.unshift(carry);
				++e;
			}
			for (len = xd.length; xd[--len] == 0;) xd.pop();
			y.d = xd;
			y.e = e;
			return external ? round(y, pr) : y;
		}
		function checkInt32(i, min, max) {
			if (i !== ~~i || i < min || i > max) throw Error(invalidArgument + i);
		}
		function digitsToString(d) {
			var i, k, ws, indexOfLastWord = d.length - 1, str = "", w = d[0];
			if (indexOfLastWord > 0) {
				str += w;
				for (i = 1; i < indexOfLastWord; i++) {
					ws = d[i] + "";
					k = LOG_BASE - ws.length;
					if (k) str += getZeroString(k);
					str += ws;
				}
				w = d[i];
				ws = w + "";
				k = LOG_BASE - ws.length;
				if (k) str += getZeroString(k);
			} else if (w === 0) return "0";
			for (; w % 10 === 0;) w /= 10;
			return str + w;
		}
		var divide = (function() {
			function multiplyInteger(x, k) {
				var temp, carry = 0, i = x.length;
				for (x = x.slice(); i--;) {
					temp = x[i] * k + carry;
					x[i] = temp % BASE | 0;
					carry = temp / BASE | 0;
				}
				if (carry) x.unshift(carry);
				return x;
			}
			function compare(a, b, aL, bL) {
				var i, r;
				if (aL != bL) r = aL > bL ? 1 : -1;
				else for (i = r = 0; i < aL; i++) if (a[i] != b[i]) {
					r = a[i] > b[i] ? 1 : -1;
					break;
				}
				return r;
			}
			function subtract(a, b, aL) {
				var i = 0;
				for (; aL--;) {
					a[aL] -= i;
					i = a[aL] < b[aL] ? 1 : 0;
					a[aL] = i * BASE + a[aL] - b[aL];
				}
				for (; !a[0] && a.length > 1;) a.shift();
			}
			return function(x, y, pr, dp) {
				var cmp, e, i, k, prod, prodL, q, qd, rem, remL, rem0, sd, t, xi, xL, yd0, yL, yz, Ctor = x.constructor, sign = x.s == y.s ? 1 : -1, xd = x.d, yd = y.d;
				if (!x.s) return new Ctor(x);
				if (!y.s) throw Error(decimalError + "Division by zero");
				e = x.e - y.e;
				yL = yd.length;
				xL = xd.length;
				q = new Ctor(sign);
				qd = q.d = [];
				for (i = 0; yd[i] == (xd[i] || 0);) ++i;
				if (yd[i] > (xd[i] || 0)) --e;
				if (pr == null) sd = pr = Ctor.precision;
				else if (dp) sd = pr + (getBase10Exponent(x) - getBase10Exponent(y)) + 1;
				else sd = pr;
				if (sd < 0) return new Ctor(0);
				sd = sd / LOG_BASE + 2 | 0;
				i = 0;
				if (yL == 1) {
					k = 0;
					yd = yd[0];
					sd++;
					for (; (i < xL || k) && sd--; i++) {
						t = k * BASE + (xd[i] || 0);
						qd[i] = t / yd | 0;
						k = t % yd | 0;
					}
				} else {
					k = BASE / (yd[0] + 1) | 0;
					if (k > 1) {
						yd = multiplyInteger(yd, k);
						xd = multiplyInteger(xd, k);
						yL = yd.length;
						xL = xd.length;
					}
					xi = yL;
					rem = xd.slice(0, yL);
					remL = rem.length;
					for (; remL < yL;) rem[remL++] = 0;
					yz = yd.slice();
					yz.unshift(0);
					yd0 = yd[0];
					if (yd[1] >= BASE / 2) ++yd0;
					do {
						k = 0;
						cmp = compare(yd, rem, yL, remL);
						if (cmp < 0) {
							rem0 = rem[0];
							if (yL != remL) rem0 = rem0 * BASE + (rem[1] || 0);
							k = rem0 / yd0 | 0;
							if (k > 1) {
								if (k >= BASE) k = BASE - 1;
								prod = multiplyInteger(yd, k);
								prodL = prod.length;
								remL = rem.length;
								cmp = compare(prod, rem, prodL, remL);
								if (cmp == 1) {
									k--;
									subtract(prod, yL < prodL ? yz : yd, prodL);
								}
							} else {
								if (k == 0) cmp = k = 1;
								prod = yd.slice();
							}
							prodL = prod.length;
							if (prodL < remL) prod.unshift(0);
							subtract(rem, prod, remL);
							if (cmp == -1) {
								remL = rem.length;
								cmp = compare(yd, rem, yL, remL);
								if (cmp < 1) {
									k++;
									subtract(rem, yL < remL ? yz : yd, remL);
								}
							}
							remL = rem.length;
						} else if (cmp === 0) {
							k++;
							rem = [0];
						}
						qd[i++] = k;
						if (cmp && rem[0]) rem[remL++] = xd[xi] || 0;
						else {
							rem = [xd[xi]];
							remL = 1;
						}
					} while ((xi++ < xL || rem[0] !== void 0) && sd--);
				}
				if (!qd[0]) qd.shift();
				q.e = e;
				return round(q, dp ? pr + getBase10Exponent(q) + 1 : pr);
			};
		})();
		function exp(x, sd) {
			var denominator, guard, pow, sum, t, wpr, i = 0, k = 0, Ctor = x.constructor, pr = Ctor.precision;
			if (getBase10Exponent(x) > 16) throw Error(exponentOutOfRange + getBase10Exponent(x));
			if (!x.s) return new Ctor(ONE);
			if (sd == null) {
				external = false;
				wpr = pr;
			} else wpr = sd;
			t = new Ctor(.03125);
			while (x.abs().gte(.1)) {
				x = x.times(t);
				k += 5;
			}
			guard = Math.log(mathpow(2, k)) / Math.LN10 * 2 + 5 | 0;
			wpr += guard;
			denominator = pow = sum = new Ctor(ONE);
			Ctor.precision = wpr;
			for (;;) {
				pow = round(pow.times(x), wpr);
				denominator = denominator.times(++i);
				t = sum.plus(divide(pow, denominator, wpr));
				if (digitsToString(t.d).slice(0, wpr) === digitsToString(sum.d).slice(0, wpr)) {
					while (k--) sum = round(sum.times(sum), wpr);
					Ctor.precision = pr;
					return sd == null ? (external = true, round(sum, pr)) : sum;
				}
				sum = t;
			}
		}
		function getBase10Exponent(x) {
			var e = x.e * LOG_BASE, w = x.d[0];
			for (; w >= 10; w /= 10) e++;
			return e;
		}
		function getLn10(Ctor, sd, pr) {
			if (sd > Ctor.LN10.sd()) {
				external = true;
				if (pr) Ctor.precision = pr;
				throw Error(decimalError + "LN10 precision limit exceeded");
			}
			return round(new Ctor(Ctor.LN10), sd);
		}
		function getZeroString(k) {
			var zs = "";
			for (; k--;) zs += "0";
			return zs;
		}
		function ln(y, sd) {
			var c, c0, denominator, e, numerator, sum, t, wpr, x2, n = 1, guard = 10, x = y, xd = x.d, Ctor = x.constructor, pr = Ctor.precision;
			if (x.s < 1) throw Error(decimalError + (x.s ? "NaN" : "-Infinity"));
			if (x.eq(ONE)) return new Ctor(0);
			if (sd == null) {
				external = false;
				wpr = pr;
			} else wpr = sd;
			if (x.eq(10)) {
				if (sd == null) external = true;
				return getLn10(Ctor, wpr);
			}
			wpr += guard;
			Ctor.precision = wpr;
			c = digitsToString(xd);
			c0 = c.charAt(0);
			e = getBase10Exponent(x);
			if (Math.abs(e) < 15e14) {
				while (c0 < 7 && c0 != 1 || c0 == 1 && c.charAt(1) > 3) {
					x = x.times(y);
					c = digitsToString(x.d);
					c0 = c.charAt(0);
					n++;
				}
				e = getBase10Exponent(x);
				if (c0 > 1) {
					x = new Ctor("0." + c);
					e++;
				} else x = new Ctor(c0 + "." + c.slice(1));
			} else {
				t = getLn10(Ctor, wpr + 2, pr).times(e + "");
				x = ln(new Ctor(c0 + "." + c.slice(1)), wpr - guard).plus(t);
				Ctor.precision = pr;
				return sd == null ? (external = true, round(x, pr)) : x;
			}
			sum = numerator = x = divide(x.minus(ONE), x.plus(ONE), wpr);
			x2 = round(x.times(x), wpr);
			denominator = 3;
			for (;;) {
				numerator = round(numerator.times(x2), wpr);
				t = sum.plus(divide(numerator, new Ctor(denominator), wpr));
				if (digitsToString(t.d).slice(0, wpr) === digitsToString(sum.d).slice(0, wpr)) {
					sum = sum.times(2);
					if (e !== 0) sum = sum.plus(getLn10(Ctor, wpr + 2, pr).times(e + ""));
					sum = divide(sum, new Ctor(n), wpr);
					Ctor.precision = pr;
					return sd == null ? (external = true, round(sum, pr)) : sum;
				}
				sum = t;
				denominator += 2;
			}
		}
		function parseDecimal(x, str) {
			var e, i, len;
			if ((e = str.indexOf(".")) > -1) str = str.replace(".", "");
			if ((i = str.search(/e/i)) > 0) {
				if (e < 0) e = i;
				e += +str.slice(i + 1);
				str = str.substring(0, i);
			} else if (e < 0) e = str.length;
			for (i = 0; str.charCodeAt(i) === 48;) ++i;
			for (len = str.length; str.charCodeAt(len - 1) === 48;) --len;
			str = str.slice(i, len);
			if (str) {
				len -= i;
				e = e - i - 1;
				x.e = mathfloor(e / LOG_BASE);
				x.d = [];
				i = (e + 1) % LOG_BASE;
				if (e < 0) i += LOG_BASE;
				if (i < len) {
					if (i) x.d.push(+str.slice(0, i));
					for (len -= LOG_BASE; i < len;) x.d.push(+str.slice(i, i += LOG_BASE));
					str = str.slice(i);
					i = LOG_BASE - str.length;
				} else i -= len;
				for (; i--;) str += "0";
				x.d.push(+str);
				if (external && (x.e > MAX_E || x.e < -MAX_E)) throw Error(exponentOutOfRange + e);
			} else {
				x.s = 0;
				x.e = 0;
				x.d = [0];
			}
			return x;
		}
		function round(x, sd, rm) {
			var i, j, k, n, rd, doRound, w, xdi, xd = x.d;
			for (n = 1, k = xd[0]; k >= 10; k /= 10) n++;
			i = sd - n;
			if (i < 0) {
				i += LOG_BASE;
				j = sd;
				w = xd[xdi = 0];
			} else {
				xdi = Math.ceil((i + 1) / LOG_BASE);
				k = xd.length;
				if (xdi >= k) return x;
				w = k = xd[xdi];
				for (n = 1; k >= 10; k /= 10) n++;
				i %= LOG_BASE;
				j = i - LOG_BASE + n;
			}
			if (rm !== void 0) {
				k = mathpow(10, n - j - 1);
				rd = w / k % 10 | 0;
				doRound = sd < 0 || xd[xdi + 1] !== void 0 || w % k;
				doRound = rm < 4 ? (rd || doRound) && (rm == 0 || rm == (x.s < 0 ? 3 : 2)) : rd > 5 || rd == 5 && (rm == 4 || doRound || rm == 6 && (i > 0 ? j > 0 ? w / mathpow(10, n - j) : 0 : xd[xdi - 1]) % 10 & 1 || rm == (x.s < 0 ? 8 : 7));
			}
			if (sd < 1 || !xd[0]) {
				if (doRound) {
					k = getBase10Exponent(x);
					xd.length = 1;
					sd = sd - k - 1;
					xd[0] = mathpow(10, (LOG_BASE - sd % LOG_BASE) % LOG_BASE);
					x.e = mathfloor(-sd / LOG_BASE) || 0;
				} else {
					xd.length = 1;
					xd[0] = x.e = x.s = 0;
				}
				return x;
			}
			if (i == 0) {
				xd.length = xdi;
				k = 1;
				xdi--;
			} else {
				xd.length = xdi + 1;
				k = mathpow(10, LOG_BASE - i);
				xd[xdi] = j > 0 ? (w / mathpow(10, n - j) % mathpow(10, j) | 0) * k : 0;
			}
			if (doRound) for (;;) if (xdi == 0) {
				if ((xd[0] += k) == BASE) {
					xd[0] = 1;
					++x.e;
				}
				break;
			} else {
				xd[xdi] += k;
				if (xd[xdi] != BASE) break;
				xd[xdi--] = 0;
				k = 1;
			}
			for (i = xd.length; xd[--i] === 0;) xd.pop();
			if (external && (x.e > MAX_E || x.e < -MAX_E)) throw Error(exponentOutOfRange + getBase10Exponent(x));
			return x;
		}
		function subtract(x, y) {
			var d, e, i, j, k, len, xd, xe, xLTy, yd, Ctor = x.constructor, pr = Ctor.precision;
			if (!x.s || !y.s) {
				if (y.s) y.s = -y.s;
				else y = new Ctor(x);
				return external ? round(y, pr) : y;
			}
			xd = x.d;
			yd = y.d;
			e = y.e;
			xe = x.e;
			xd = xd.slice();
			k = xe - e;
			if (k) {
				xLTy = k < 0;
				if (xLTy) {
					d = xd;
					k = -k;
					len = yd.length;
				} else {
					d = yd;
					e = xe;
					len = xd.length;
				}
				i = Math.max(Math.ceil(pr / LOG_BASE), len) + 2;
				if (k > i) {
					k = i;
					d.length = 1;
				}
				d.reverse();
				for (i = k; i--;) d.push(0);
				d.reverse();
			} else {
				i = xd.length;
				len = yd.length;
				xLTy = i < len;
				if (xLTy) len = i;
				for (i = 0; i < len; i++) if (xd[i] != yd[i]) {
					xLTy = xd[i] < yd[i];
					break;
				}
				k = 0;
			}
			if (xLTy) {
				d = xd;
				xd = yd;
				yd = d;
				y.s = -y.s;
			}
			len = xd.length;
			for (i = yd.length - len; i > 0; --i) xd[len++] = 0;
			for (i = yd.length; i > k;) {
				if (xd[--i] < yd[i]) {
					for (j = i; j && xd[--j] === 0;) xd[j] = BASE - 1;
					--xd[j];
					xd[i] += BASE;
				}
				xd[i] -= yd[i];
			}
			for (; xd[--len] === 0;) xd.pop();
			for (; xd[0] === 0; xd.shift()) --e;
			if (!xd[0]) return new Ctor(0);
			y.d = xd;
			y.e = e;
			return external ? round(y, pr) : y;
		}
		function toString(x, isExp, sd) {
			var k, e = getBase10Exponent(x), str = digitsToString(x.d), len = str.length;
			if (isExp) {
				if (sd && (k = sd - len) > 0) str = str.charAt(0) + "." + str.slice(1) + getZeroString(k);
				else if (len > 1) str = str.charAt(0) + "." + str.slice(1);
				str = str + (e < 0 ? "e" : "e+") + e;
			} else if (e < 0) {
				str = "0." + getZeroString(-e - 1) + str;
				if (sd && (k = sd - len) > 0) str += getZeroString(k);
			} else if (e >= len) {
				str += getZeroString(e + 1 - len);
				if (sd && (k = sd - e - 1) > 0) str = str + "." + getZeroString(k);
			} else {
				if ((k = e + 1) < len) str = str.slice(0, k) + "." + str.slice(k);
				if (sd && (k = sd - len) > 0) {
					if (e + 1 === len) str += ".";
					str += getZeroString(k);
				}
			}
			return x.s < 0 ? "-" + str : str;
		}
		function truncate(arr, len) {
			if (arr.length > len) {
				arr.length = len;
				return true;
			}
		}
		function clone(obj) {
			var i, p, ps;
			function Decimal(value) {
				var x = this;
				if (!(x instanceof Decimal)) return new Decimal(value);
				x.constructor = Decimal;
				if (value instanceof Decimal) {
					x.s = value.s;
					x.e = value.e;
					x.d = (value = value.d) ? value.slice() : value;
					return;
				}
				if (typeof value === "number") {
					if (value * 0 !== 0) throw Error(invalidArgument + value);
					if (value > 0) x.s = 1;
					else if (value < 0) {
						value = -value;
						x.s = -1;
					} else {
						x.s = 0;
						x.e = 0;
						x.d = [0];
						return;
					}
					if (value === ~~value && value < 1e7) {
						x.e = 0;
						x.d = [value];
						return;
					}
					return parseDecimal(x, value.toString());
				} else if (typeof value !== "string") throw Error(invalidArgument + value);
				if (value.charCodeAt(0) === 45) {
					value = value.slice(1);
					x.s = -1;
				} else x.s = 1;
				if (isDecimal.test(value)) parseDecimal(x, value);
				else throw Error(invalidArgument + value);
			}
			Decimal.prototype = P;
			Decimal.ROUND_UP = 0;
			Decimal.ROUND_DOWN = 1;
			Decimal.ROUND_CEIL = 2;
			Decimal.ROUND_FLOOR = 3;
			Decimal.ROUND_HALF_UP = 4;
			Decimal.ROUND_HALF_DOWN = 5;
			Decimal.ROUND_HALF_EVEN = 6;
			Decimal.ROUND_HALF_CEIL = 7;
			Decimal.ROUND_HALF_FLOOR = 8;
			Decimal.clone = clone;
			Decimal.config = Decimal.set = config;
			if (obj === void 0) obj = {};
			if (obj) {
				ps = [
					"precision",
					"rounding",
					"toExpNeg",
					"toExpPos",
					"LN10"
				];
				for (i = 0; i < ps.length;) if (!obj.hasOwnProperty(p = ps[i++])) obj[p] = this[p];
			}
			Decimal.config(obj);
			return Decimal;
		}
		function config(obj) {
			if (!obj || typeof obj !== "object") throw Error(decimalError + "Object expected");
			var i, p, v, ps = [
				"precision",
				1,
				MAX_DIGITS,
				"rounding",
				0,
				8,
				"toExpNeg",
				-1 / 0,
				0,
				"toExpPos",
				0,
				1 / 0
			];
			for (i = 0; i < ps.length; i += 3) if ((v = obj[p = ps[i]]) !== void 0) {
				if (mathfloor(v) === v && v >= ps[i + 1] && v <= ps[i + 2]) this[p] = v;
				else throw Error(invalidArgument + p + ": " + v);
			}
			if ((v = obj[p = "LN10"]) !== void 0) {
				if (v == Math.LN10) this[p] = new this(v);
				else throw Error(invalidArgument + p + ": " + v);
			}
			return this;
		}
		Decimal = clone(Decimal);
		Decimal["default"] = Decimal.Decimal = Decimal;
		ONE = new Decimal(1);
		if (typeof define == "function" && define.amd) define(function() {
			return Decimal;
		});
		else if (typeof module != "undefined" && module.exports) module.exports = Decimal;
		else {
			if (!globalScope) globalScope = typeof self != "undefined" && self && self.self == self ? self : Function("return this")();
			globalScope.Decimal = Decimal;
		}
	})(this$1);
})))(), 1);
/**
* Konvensi angka:
* - Rupiah selalu integer (Rp).
* - Persen disimpan sebagai basis point (bp): 1% = 100 bp, 100% = 10000 bp.
* - Perhitungan antara memakai Decimal (bukan float), dibulatkan ke rupiah di akhir.
*/
import_decimal.default.set({
	precision: 40,
	rounding: import_decimal.default.ROUND_HALF_UP
});
const BP_FULL = 1e4;
const D = (v) => new import_decimal.default(v);
function bpToFraction(bp) {
	return D(bp).div(BP_FULL);
}
/** Bulatkan Decimal ke rupiah (half up). */
function toRp(v) {
	return v.toDecimalPlaces(0, import_decimal.default.ROUND_HALF_UP).toNumber();
}
/** Bulatkan Decimal ke rupiah ke atas (dipakai untuk harga jual agar margin tidak tergerus). */
function toRpCeil(v) {
	return v.toDecimalPlaces(0, import_decimal.default.ROUND_UP).toNumber();
}
/** Bulatkan Decimal ke bp (half up). */
function toBp(v) {
	return v.toDecimalPlaces(0, import_decimal.default.ROUND_HALF_UP).toNumber();
}
function percentToBp(percent) {
	return toBp(D(percent).times(100));
}
// src/domain/units.ts
const FACTOR = {
	gr: {
		family: "massa",
		toBase: 1
	},
	kg: {
		family: "massa",
		toBase: 1e3
	},
	ml: {
		family: "volume",
		toBase: 1
	},
	liter: {
		family: "volume",
		toBase: 1e3
	},
	pcs: {
		family: "jumlah",
		toBase: 1
	},
	cm: {
		family: "panjang",
		toBase: 1
	},
	meter: {
		family: "panjang",
		toBase: 100
	},
	jam: {
		family: "waktu",
		toBase: 1
	}
};
function areCompatible(a, b) {
	return FACTOR[a].family === FACTOR[b].family;
}
/** Konversi jumlah antar satuan. Mengembalikan null kalau satuan tidak sejenis (mis. kg ke liter). */
function convertQty(qty, from, to) {
	if (!areCompatible(from, to)) return null;
	return D(qty).times(FACTOR[from].toBase).div(FACTOR[to].toBase);
}
// src/domain/hpp.ts
const ZERO = D(0);
function safeNum(n) {
	return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
}
/** Biaya satu baris bahan per batch, termasuk susut. Null kalau satuan tidak cocok. */
function materialLineCost(m) {
	const qtyInPriceUnit = convertQty(safeNum(m.qty), m.qtyUnit, m.priceUnit);
	if (qtyInPriceUnit === null) return null;
	return qtyInPriceUnit.times(safeNum(m.pricePerUnit)).times(D(1).plus(bpToFraction(safeNum(m.wasteBp))));
}
/** Overhead per unit, aman terhadap bagi nol. */
function overheadPerUnit(o, hoursPerUnit) {
	if (!o || safeNum(o.monthlyTotal) === 0) return { value: ZERO };
	if (o.method === "perUnit") {
		if (safeNum(o.monthlyUnits) === 0) return {
			value: ZERO,
			warning: "Target produksi per bulan masih 0, overhead belum dibebankan ke produk."
		};
		return { value: D(o.monthlyTotal).div(o.monthlyUnits) };
	}
	if (safeNum(o.monthlyHours) === 0) return {
		value: ZERO,
		warning: "Jam kerja per bulan masih 0, overhead belum dibebankan ke produk."
	};
	if (hoursPerUnit === 0) return {
		value: ZERO,
		warning: "Produk ini belum punya jam kerja, overhead per jam tidak bisa dibebankan."
	};
	return { value: D(o.monthlyTotal).div(o.monthlyHours).times(hoursPerUnit) };
}
function calcHpp(input) {
	const warnings = [];
	const errors = [];
	const yieldN = safeNum(input.batchYield);
	if (yieldN === 0) errors.push("Hasil per batch harus lebih dari 0.");
	const per = (batchCost) => yieldN === 0 ? ZERO : batchCost.div(yieldN);
	let materialsBatch = ZERO;
	for (const m of input.materials) {
		const c = materialLineCost(m);
		if (c === null) {
			errors.push(`Satuan "${m.name}" tidak cocok (${m.qtyUnit} vs ${m.priceUnit}).`);
			continue;
		}
		if (safeNum(m.qty) === 0) warnings.push(`Jumlah pakai "${m.name}" masih 0.`);
		if (safeNum(m.pricePerUnit) === 0) warnings.push(`Harga "${m.name}" masih Rp 0.`);
		materialsBatch = materialsBatch.plus(c);
	}
	const materials = per(materialsBatch);
	let labor = ZERO;
	let hoursPerUnit = 0;
	if (input.labor.mode === "perUnit") labor = D(safeNum(input.labor.perUnitRp));
	else {
		const h = safeNum(input.labor.hoursPerBatch);
		labor = per(D(h).times(safeNum(input.labor.ratePerHour)));
		hoursPerUnit = yieldN === 0 ? 0 : D(h).div(yieldN).toNumber();
	}
	const packaging = D(safeNum(input.packagingPerUnit));
	let other = ZERO;
	for (const c of input.otherCosts) {
		const amt = D(safeNum(c.amount));
		other = other.plus(c.per === "unit" ? amt : per(amt));
	}
	let setup = ZERO;
	if (input.setup && safeNum(input.setup.cost) > 0) {
		if (safeNum(input.setup.orderQty) === 0) warnings.push("Jumlah order untuk biaya setup masih 0, setup belum dibebankan.");
		else setup = D(input.setup.cost).div(input.setup.orderQty);
	}
	let machine = ZERO;
	if (input.machine) machine = per(D(safeNum(input.machine.hoursPerBatch)).times(safeNum(input.machine.ratePerHour)));
	const oh = overheadPerUnit(input.overhead, hoursPerUnit);
	if (oh.warning) warnings.push(oh.warning);
	const variable = materials.plus(labor).plus(packaging).plus(other).plus(setup).plus(machine);
	const hpp = variable.plus(oh.value);
	return {
		materials: toRp(materials),
		labor: toRp(labor),
		packaging: toRp(packaging),
		other: toRp(other),
		setup: toRp(setup),
		machine: toRp(machine),
		overhead: toRp(oh.value),
		hpp: toRp(hpp),
		variable: toRp(variable),
		exact: {
			hpp,
			variable,
			overhead: oh.value
		},
		hoursPerUnit,
		warnings,
		errors
	};
}
// src/domain/pricing.ts
/** Markup: harga = HPP x (1 + markup%) */
function priceFromMarkup(hpp, markupBp) {
	if (hpp < 0 || markupBp < 0) return {
		ok: false,
		error: "HPP dan markup tidak boleh negatif."
	};
	return {
		ok: true,
		value: toRpCeil(D(hpp).times(D(1).plus(bpToFraction(markupBp))))
	};
}
/** Target margin: harga = HPP / (1 - margin%) */
function priceFromMargin(hpp, marginBp) {
	if (hpp < 0 || marginBp < 0) return {
		ok: false,
		error: "HPP dan margin tidak boleh negatif."
	};
	if (marginBp >= 1e4) return {
		ok: false,
		error: "Margin harus di bawah 100%. Margin 100% artinya harga tak terhingga."
	};
	return {
		ok: true,
		value: toRpCeil(D(hpp).div(D(1).minus(bpToFraction(marginBp))))
	};
}
/** Target laba rupiah: harga = HPP + laba */
function priceFromProfit(hpp, profit) {
	if (hpp < 0 || profit < 0) return {
		ok: false,
		error: "HPP dan laba tidak boleh negatif."
	};
	return {
		ok: true,
		value: hpp + profit
	};
}
function priceByMethod(hpp, method, value) {
	if (method === "markup") return priceFromMarkup(hpp, value);
	if (method === "margin") return priceFromMargin(hpp, value);
	return priceFromProfit(hpp, value);
}
/** Margin = (harga - HPP) / harga. Harga 0 -> null. */
function marginOf(price, cost) {
	if (price <= 0) return null;
	return toBp(D(price).minus(cost).div(price).times(BP_FULL));
}
const DEFAULT_THRESHOLDS = { thinBelowBp: 2e3 };
function statusOf(marginBp, t = DEFAULT_THRESHOLDS) {
	if (marginBp === null || marginBp < 0) return "rugi";
	if (marginBp < t.thinBelowBp) return "tipis";
	return "sehat";
}
// src/domain/rounding.ts
/**
* Pembulatan harga jual. Selalu ke ATAS supaya margin tidak turun.
* - r500:  21.150 -> 21.500
* - r1000: 21.150 -> 22.000
* - psych: 21.500 -> 21.900, 21.900 -> 21.900, 21.901 -> 22.900, 500 -> 900
*/
function roundPrice(price, mode) {
	if (!Number.isFinite(price) || price <= 0) return Math.max(0, Math.round(price || 0));
	const p = D(price);
	const ceilTo = (step) => p.div(step).toDecimalPlaces(0, import_decimal.default.ROUND_UP).times(step).toNumber();
	switch (mode) {
		case "r500": return ceilTo(500);
		case "r1000": return ceilTo(1e3);
		case "psych": return p.plus(100).div(1e3).toDecimalPlaces(0, import_decimal.default.ROUND_UP).times(1e3).minus(100).toNumber();
		default: return price;
	}
}
// src/domain/channel.ts
const NO_FEES = {
	feeBp: 0,
	voucherBp: 0,
	discountBp: 0,
	serviceFeeRp: 0,
	shippingSubsidyRp: 0
};
function percentCutsBp(fees, taxBp) {
	return fees.feeBp + fees.voucherBp + fees.discountBp + taxBp;
}
/**
* Harga per channel:
*   harga = (HPP + biaya tetap per order) / (1 - fee% - voucher% - diskon% - pajak% - margin%)
* Target laba rupiah:
*   harga = (HPP + biaya tetap + laba) / (1 - fee% - voucher% - diskon% - pajak%)
* Kalau penyebut <= 0 -> error yang jelas (bukan angka aneh).
*/
function channelPrice(input) {
	const { hpp, fees, taxBp, target } = input;
	const units = input.unitsPerOrder && input.unitsPerOrder > 0 ? input.unitsPerOrder : 1;
	if ([
		hpp,
		fees.feeBp,
		fees.voucherBp,
		fees.discountBp,
		fees.serviceFeeRp,
		fees.shippingSubsidyRp,
		taxBp
	].some((n) => !Number.isFinite(n) || n < 0)) return {
		ok: false,
		error: "Ada angka biaya yang kosong atau negatif."
	};
	const cuts = percentCutsBp(fees, taxBp);
	const marginBp = target.kind === "margin" ? target.bp : 0;
	if (target.kind === "margin" && (!Number.isFinite(target.bp) || target.bp < 0)) return {
		ok: false,
		error: "Target margin tidak valid."
	};
	if (target.kind === "profit" && (!Number.isFinite(target.rp) || target.rp < 0)) return {
		ok: false,
		error: "Target laba tidak valid."
	};
	const denomBp = BP_FULL - cuts - marginBp;
	if (denomBp <= 0) {
		const pct = (n) => `${D(n).div(100).toString().replace(".", ",")}%`;
		return {
			ok: false,
			error: `Total potongan ${pct(cuts)} + target margin ${pct(marginBp)} = ${pct(cuts + marginBp)}, sudah 100% atau lebih. Harga tidak mungkin dihitung. Turunkan target margin atau kurangi fee/voucher/diskon.`
		};
	}
	const fixedPerUnit = D(fees.serviceFeeRp + fees.shippingSubsidyRp).div(units);
	return {
		ok: true,
		value: {
			price: toRpCeil(D(hpp).plus(fixedPerUnit).plus(target.kind === "profit" ? target.rp : 0).div(D(denomBp).div(BP_FULL))),
			fixedPerUnit: toRp(fixedPerUnit),
			totalCutBp: cuts
		}
	};
}
/** Rincian dari harga jual tertentu: berapa terpotong, berapa bersih, berapa laba. */
function channelBreakdown(price, hpp, fees, taxBp, unitsPerOrder = 1) {
	const p = D(price);
	const units = unitsPerOrder > 0 ? unitsPerOrder : 1;
	const fee = p.times(bpToFraction(fees.feeBp));
	const voucher = p.times(bpToFraction(fees.voucherBp));
	const discount = p.times(bpToFraction(fees.discountBp));
	const tax = p.times(bpToFraction(taxBp));
	const fixed = D(fees.serviceFeeRp + fees.shippingSubsidyRp).div(units);
	const net = p.minus(fee).minus(voucher).minus(discount).minus(tax).minus(fixed);
	const profit = net.minus(hpp);
	return {
		price,
		fee: toRp(fee),
		voucher: toRp(voucher),
		discount: toRp(discount),
		tax: toRp(tax),
		fixed: toRp(fixed),
		net: toRp(net),
		profit: toRp(profit),
		marginBp: price > 0 ? toBp(profit.div(p).times(BP_FULL)) : null,
		exactProfit: profit
	};
}
/** PPN 11% ditambahkan di atas harga (dibayar pembeli), bukan memotong margin. */
function withPpn(price, ppnBp) {
	return toRpCeil(D(price).times(D(1).plus(bpToFraction(ppnBp))));
}
// src/domain/tiers.ts
function tierPrices(retailPrice, hpp, cfg, t = DEFAULT_THRESHOLDS) {
	const mk = (tier, label, discountBp, minQty) => {
		const price = toRp(D(retailPrice).times(D(1).minus(bpToFraction(Math.min(discountBp, 1e4)))));
		const m = marginOf(price, hpp);
		return {
			tier,
			label,
			price,
			discountBp,
			minQty,
			profit: price - hpp,
			marginBp: m,
			status: statusOf(m, t),
			profitable: price > hpp
		};
	};
	return [
		mk("eceran", "Eceran", 0, 1),
		mk("reseller", "Reseller", cfg.resellerDiscountBp, 1),
		mk("grosir", "Grosir", cfg.grosirDiscountBp, Math.max(1, cfg.grosirMinQty))
	];
}
// src/data/compute.ts
function makeCtx(materials, overheads, settings) {
	return {
		materials: new Map(materials.map((m) => [m.id, m])),
		overheadTotal: overheads.reduce((s, o) => s + (Number.isFinite(o.monthlyRp) ? o.monthlyRp : 0), 0),
		settings
	};
}
function thresholds(s) {
	return { thinBelowBp: s.thinBelowBp };
}
function taxBp(s) {
	return s.pphEnabled ? s.pphBp : 0;
}
function toHppInput(p, ctx) {
	const missing = [];
	const materials = [];
	for (const line of p.recipe) {
		const m = ctx.materials.get(line.materialId);
		if (!m) {
			missing.push(line.materialId);
			continue;
		}
		materials.push({
			name: m.name,
			pricePerUnit: m.pricePerUnit,
			priceUnit: m.unit,
			qty: line.qty,
			qtyUnit: line.qtyUnit,
			wasteBp: line.wasteBp
		});
	}
	return {
		missing,
		input: {
			batchYield: p.batchYield,
			materials,
			labor: p.labor,
			packagingPerUnit: p.packagingPerUnit,
			otherCosts: p.otherCosts,
			setup: p.setup,
			machine: p.machine,
			overhead: {
				method: ctx.settings.overheadMethod,
				monthlyTotal: ctx.overheadTotal,
				monthlyUnits: ctx.settings.monthlyUnits,
				monthlyHours: ctx.settings.monthlyHours
			}
		}
	};
}
/** Target margin yang setara untuk dipakai di channel. Markup m -> margin m/(1+m). */
function channelTarget(p) {
	if (p.pricing.method === "profit") return {
		kind: "profit",
		rp: p.pricing.value
	};
	if (p.pricing.method === "margin") return {
		kind: "margin",
		bp: p.pricing.value
	};
	const m = D(p.pricing.value).div(BP_FULL);
	return {
		kind: "margin",
		bp: toBp(m.div(D(1).plus(m)).times(BP_FULL))
	};
}
function computeProduct(p, ctx, hppInputOverride) {
	const { input, missing } = toHppInput(p, ctx);
	const hpp = calcHpp(hppInputOverride ?? input);
	const errors = [...hpp.errors];
	if (missing.length) errors.push(`${missing.length} bahan di resep sudah dihapus dari daftar bahan.`);
	const r = priceByMethod(hpp.hpp, p.pricing.method, p.pricing.value);
	const rawPrice = r.ok ? r.value : null;
	const recommended = rawPrice === null ? null : roundPrice(rawPrice, p.rounding);
	const price = p.currentPrice && p.currentPrice > 0 ? p.currentPrice : recommended;
	const marginBp = price === null ? null : marginOf(price, hpp.hpp);
	const t = thresholds(ctx.settings);
	const belowMin = marginBp !== null && marginBp < ctx.settings.minMarginBp;
	let suggested = null;
	if (belowMin) {
		const target = Math.max(ctx.settings.minMarginBp, p.pricing.method === "margin" ? p.pricing.value : ctx.settings.defaultMarginBp);
		const s = priceByMethod(hpp.hpp, "margin", target);
		suggested = s.ok ? roundPrice(s.value, p.rounding) : null;
	}
	return {
		hpp,
		rawPrice,
		recommended,
		price,
		marginBp,
		profit: price === null ? null : price - hpp.hpp,
		status: statusOf(marginBp, t),
		priceError: r.ok ? void 0 : r.error,
		belowHpp: price !== null && price < hpp.hpp,
		belowMin,
		suggested,
		warnings: hpp.warnings,
		errors
	};
}
function computeChannels(p, calc, channels, s) {
	const target = channelTarget(p);
	return channels.filter((c) => c.enabled).sort((a, b) => a.order - b.order).map((c) => {
		const r = channelPrice({
			hpp: calc.hpp.hpp,
			fees: c,
			taxBp: taxBp(s),
			target
		});
		if (!r.ok) return {
			channel: c,
			ok: false,
			error: r.error,
			price: null,
			rounded: null,
			priceWithPpn: null,
			breakdown: null
		};
		const rounded = roundPrice(r.value.price, p.rounding);
		return {
			channel: c,
			ok: true,
			price: r.value.price,
			rounded,
			priceWithPpn: s.ppnEnabled ? withPpn(rounded, s.ppnBp) : null,
			breakdown: channelBreakdown(rounded, calc.hpp.hpp, c, taxBp(s))
		};
	});
}
// src/domain/validate.ts
/**
* Parse input rupiah dari teks: "1.250.000", "Rp 1.250.000", "1250000".
* Kosong, negatif, NaN, dan angka di atas Rp 1 triliun ditolak.
*/
function parseRupiah(input, opts = {}) {
	if (typeof input === "number") return checkRp(input);
	const raw = (input ?? "").toString().trim();
	if (raw === "") return opts.allowEmpty ? {
		ok: true,
		value: 0
	} : {
		ok: false,
		error: "Wajib diisi"
	};
	if (/^-/.test(raw.replace(/^rp\s*/i, ""))) return {
		ok: false,
		error: "Tidak boleh negatif"
	};
	const cleaned = raw.replace(/^rp\s*/i, "").replace(/\s/g, "");
	if (!/^[0-9.]*(,[0-9]*)?$/.test(cleaned)) return {
		ok: false,
		error: "Hanya angka"
	};
	const normalized = cleaned.replace(/\./g, "").replace(",", ".");
	if (normalized === "" || normalized === ".") return {
		ok: false,
		error: "Hanya angka"
	};
	const n = Number(normalized);
	return checkRp(Math.round(n));
}
function checkRp(n) {
	if (!Number.isFinite(n)) return {
		ok: false,
		error: "Angka tidak valid"
	};
	if (n < 0) return {
		ok: false,
		error: "Tidak boleh negatif"
	};
	if (n > 1e12) return {
		ok: false,
		error: "Angka terlalu besar (maks Rp 1 triliun)"
	};
	return {
		ok: true,
		value: Math.round(n)
	};
}
/** Parse angka desimal (jumlah pakai, jam, dll). "1,2" atau "1.2" -> 1.2 */
function parseDecimal(input, opts = {}) {
	const max = opts.max ?? 1e9;
	if (typeof input === "number") {
		if (!Number.isFinite(input)) return {
			ok: false,
			error: "Angka tidak valid"
		};
		if (input < 0) return {
			ok: false,
			error: "Tidak boleh negatif"
		};
		if (input > max) return {
			ok: false,
			error: "Angka terlalu besar"
		};
		return {
			ok: true,
			value: input
		};
	}
	const raw = (input ?? "").toString().trim();
	if (raw === "") return opts.allowEmpty ? {
		ok: true,
		value: 0
	} : {
		ok: false,
		error: "Wajib diisi"
	};
	if (raw.startsWith("-")) return {
		ok: false,
		error: "Tidak boleh negatif"
	};
	const s = raw.replace(/\s/g, "");
	let normalized;
	if (s.includes(",")) normalized = s.replace(/\./g, "").replace(",", ".");
	else if (/^\d{1,3}(\.\d{3})+$/.test(s)) normalized = s.replace(/\./g, "");
	else normalized = s;
	if (!/^\d*\.?\d*$/.test(normalized) || normalized === "" || normalized === ".") return {
		ok: false,
		error: "Hanya angka"
	};
	return parseDecimal(Number(normalized), opts);
}
/** Parse persen "8", "8,5" -> bp. Batas 0..100% kecuali opts.max (dalam persen). */
function parsePercent(input, opts = {}) {
	const r = parseDecimal(input, {
		allowEmpty: opts.allowEmpty,
		max: opts.maxPercent ?? 100
	});
	if (!r.ok) return r.error === "Angka terlalu besar" ? {
		ok: false,
		error: `Maksimal ${opts.maxPercent ?? 100}%`
	} : r;
	return {
		ok: true,
		value: percentToBp(r.value)
	};
}
// src/data/seed.ts
const DEFAULT_SETTINGS = (now = Date.now()) => ({
	id: "app",
	businessName: "",
	thinBelowBp: 2e3,
	minMarginBp: 2e3,
	defaultMarginBp: 4e3,
	overheadMethod: "perUnit",
	monthlyUnits: 2e3,
	monthlyHours: 200,
	pphEnabled: false,
	pphBp: 50,
	ppnEnabled: false,
	ppnBp: 1100,
	defaultRounding: "r500",
	lastBackupAt: null,
	onboardingDone: false,
	createdAt: now
});
// audit/compare.ts
function toApp(s) {
	const mats = s.input.materials.map((m, i) => ({
		id: `m${i}`,
		name: `m${i}`,
		unit: m.priceUnit,
		pricePerUnit: m.price,
		updatedAt: 0
	}));
	const settings = {
		...DEFAULT_SETTINGS(0),
		pphEnabled: s.taxBp > 0,
		pphBp: s.taxBp || 50,
		ppnEnabled: !!s.ppnBp,
		ppnBp: s.ppnBp || 1100
	};
	let overheads = [];
	if (s.input.overheadPerUnit) {
		overheads = [{
			id: "o",
			name: "o",
			monthlyRp: s.input.overheadPerUnit
		}];
		settings.overheadMethod = "perUnit";
		settings.monthlyUnits = 1;
	} else if (s.input.overhead) {
		overheads = [{
			id: "o",
			name: "o",
			monthlyRp: s.input.overhead.monthly
		}];
		settings.overheadMethod = s.input.overhead.method;
		settings.monthlyHours = s.input.overhead.hours ?? 0;
		settings.monthlyUnits = s.input.overhead.units ?? 0;
	}
	const labor = s.input.labor.mode === "perUnit" ? {
		mode: "perUnit",
		perUnitRp: s.input.labor.perUnit
	} : {
		mode: "hourly",
		hoursPerBatch: s.input.labor.hours,
		ratePerHour: s.input.labor.rate
	};
	const p = {
		id: s.id,
		name: s.id,
		typeId: "makanan",
		batchYield: s.input.batchYield,
		recipe: s.input.materials.map((m, i) => ({
			materialId: `m${i}`,
			qty: m.qty,
			qtyUnit: m.qtyUnit,
			wasteBp: m.wasteBp
		})),
		labor,
		packagingPerUnit: s.input.packaging ?? 0,
		otherCosts: [],
		setup: s.input.setup ? {
			cost: s.input.setup.cost,
			orderQty: s.input.setup.qty
		} : void 0,
		pricing: s.pricing,
		rounding: s.rounding,
		tiers: {
			resellerDiscountBp: s.resellerBp ?? 2e3,
			grosirDiscountBp: 2500,
			grosirMinQty: 12
		},
		notes: "",
		createdAt: 0,
		updatedAt: 0
	};
	const channels = Object.entries(s.channels).map(([k, c], i) => ({
		id: k,
		name: k,
		enabled: true,
		order: i,
		feeBp: c.feeBp,
		voucherBp: c.voucherBp,
		discountBp: c.discountBp,
		serviceFeeRp: c.serviceFeeRp,
		shippingSubsidyRp: 0
	}));
	const calc = computeProduct(p, makeCtx(mats, overheads, settings));
	return {
		calc,
		rows: computeChannels(p, calc, channels, settings),
		tiers: calc.price === null ? [] : tierPrices(calc.price, calc.hpp.hpp, p.tiers)
	};
}
const report = [];
let mismatches = 0;
for (const s of SCENARIOS) {
	const ind = run(s);
	const app = toApp(s);
	const diffs = [];
	if (app.calc.hpp.hpp !== ind.hpp) diffs.push(`HPP app ${app.calc.hpp.hpp} vs independen ${ind.hpp}`);
	if (app.calc.price !== ind.price) diffs.push(`harga app ${app.calc.price} vs ${ind.price}`);
	if (ind.reseller !== void 0) {
		const r = app.tiers.find((t) => t.tier === "reseller");
		if (r?.price !== ind.reseller) diffs.push(`reseller app ${r?.price} vs ${ind.reseller}`);
	}
	for (const row of app.rows) {
		const c = ind.channels[row.channel.id];
		if (c.error) {
			if (row.ok) diffs.push(`channel ${row.channel.id}: app TIDAK error (harga ${row.rounded})`);
			continue;
		}
		if (!row.ok) {
			diffs.push(`channel ${row.channel.id}: app error ${row.error}`);
			continue;
		}
		if (row.price !== c.raw) diffs.push(`channel ${row.channel.id} raw app ${row.price} vs ${c.raw}`);
		if (row.rounded !== c.rounded) diffs.push(`channel ${row.channel.id} bulat app ${row.rounded} vs ${c.rounded}`);
		if (c.withPpn && row.priceWithPpn !== c.withPpn) diffs.push(`PPN app ${row.priceWithPpn} vs ${c.withPpn}`);
		if (row.breakdown && Math.abs(row.breakdown.net - c.net) > 0) diffs.push(`net app ${row.breakdown.net} vs ${c.net}`);
	}
	if (diffs.length) mismatches++;
	report.push({
		id: s.id,
		independen: {
			hpp: ind.hpp,
			price: ind.price,
			reseller: ind.reseller,
			channels: Object.fromEntries(Object.entries(ind.channels).map(([k, v]) => [k, v.error ?? v.rounded]))
		},
		app: {
			hpp: app.calc.hpp.hpp,
			price: app.calc.price,
			priceError: app.calc.priceError,
			channels: Object.fromEntries(app.rows.map((r) => [r.channel.id, r.ok ? r.rounded : r.error])),
			marginBp: app.calc.marginBp,
			channelMarginBp: Object.fromEntries(app.rows.map((r) => [r.channel.id, r.breakdown?.marginBp ?? null]))
		},
		diffs
	});
	console.log(`${diffs.length ? "BEDA" : "SAMA"} ${s.id}: app HPP ${app.calc.hpp.hpp} harga ${app.calc.price} | channel ${app.rows.map((r) => `${r.channel.id}=${r.ok ? r.rounded : "ERR"}`).join(", ")}${diffs.length ? "\n   " + diffs.join("\n   ") : ""}`);
}
const rnd = ROUNDING_CASES.map(([p, m, e]) => ({
	p,
	m,
	e,
	app: roundPrice(p, m)
}));
const rndBad = rnd.filter((x) => x.app !== x.e);
console.log("Pembulatan app vs spesifikasi:", rndBad.length ? rndBad : `semua ${rnd.length} kasus sama`);
const edge = {};
const base = {
	batchYield: 1,
	materials: [],
	labor: {
		mode: "perUnit",
		perUnitRp: 0
	},
	packagingPerUnit: 0,
	otherCosts: []
};
edge["calcHpp yield 0"] = calcHpp({
	...base,
	batchYield: 0
}).errors;
edge["calcHpp yield NaN"] = calcHpp({
	...base,
	batchYield: NaN
}).errors;
edge["calcHpp nilai negatif (perUnit -5000)"] = calcHpp({
	...base,
	labor: {
		mode: "perUnit",
		perUnitRp: -5e3
	}
}).hpp;
edge["calcHpp NaN kemasan"] = calcHpp({
	...base,
	packagingPerUnit: NaN
}).hpp;
edge["calcHpp Infinity kemasan"] = calcHpp({
	...base,
	packagingPerUnit: 1e400
}).hpp;
edge["calcHpp satuan tidak cocok kg vs liter"] = calcHpp({
	...base,
	materials: [{
		name: "x",
		pricePerUnit: 1e3,
		priceUnit: "kg",
		qty: 1,
		qtyUnit: "liter",
		wasteBp: 0
	}]
}).errors;
edge["priceFromMargin 100%"] = priceFromMargin(1e3, 1e4);
edge["priceFromMargin 99,99%"] = priceFromMargin(1e3, 9999);
edge["priceFromMargin negatif"] = priceFromMargin(1e3, -1);
edge["priceFromMarkup HPP 0"] = priceFromMarkup(0, 5e3);
edge["marginOf harga 0"] = marginOf(0, 100);
edge["channelPrice penyebut tepat 0"] = channelPrice({
	hpp: 1e3,
	fees: {
		...NO_FEES,
		feeBp: 6e3
	},
	taxBp: 0,
	target: {
		kind: "margin",
		bp: 4e3
	}
});
edge["channelPrice penyebut negatif"] = channelPrice({
	hpp: 1e3,
	fees: {
		...NO_FEES,
		feeBp: 9e3
	},
	taxBp: 500,
	target: {
		kind: "margin",
		bp: 4e3
	}
});
edge["channelPrice NaN fee"] = channelPrice({
	hpp: 1e3,
	fees: {
		...NO_FEES,
		feeBp: NaN
	},
	taxBp: 0,
	target: {
		kind: "margin",
		bp: 4e3
	}
});
edge["channelPrice target laba, potongan 100%"] = channelPrice({
	hpp: 1e3,
	fees: {
		...NO_FEES,
		feeBp: 1e4
	},
	taxBp: 0,
	target: {
		kind: "profit",
		rp: 100
	}
});
edge["channelBreakdown harga 0"] = channelBreakdown(0, 1e3, NO_FEES, 0).marginBp;
edge["roundPrice NaN"] = roundPrice(NaN, "r500");
edge["roundPrice negatif"] = roundPrice(-100, "psych");
edge["roundPrice 0 psych"] = roundPrice(0, "psych");
edge["roundPrice 1e15 psych"] = roundPrice(1e15, "psych");
edge["parseRupiah \"\""] = parseRupiah("");
edge["parseRupiah \"-1\""] = parseRupiah("-1");
edge["parseRupiah \"abc\""] = parseRupiah("abc");
edge["parseRupiah \"1.000.000.000.001\""] = parseRupiah("1.000.000.000.001");
edge["parseRupiah \"1.000.000.000.000\""] = parseRupiah("1.000.000.000.000");
edge["parseRupiah \"NaN\""] = parseRupiah("NaN");
edge["parseRupiah \"1e5\""] = parseRupiah("1e5");
edge["parseRupiah \"1.2.3\""] = parseRupiah("1.2.3");
edge["parseDecimal \"1,25\""] = parseDecimal("1,25");
edge["parseDecimal \"1.25\""] = parseDecimal("1.25");
edge["parseDecimal \"1.250\" (ambigu)"] = parseDecimal("1.250");
edge["parseDecimal \"0.250\""] = parseDecimal("0.250");
edge["parseDecimal \"Infinity\""] = parseDecimal("Infinity");
edge["parsePercent \"100,5\""] = parsePercent("100,5");
edge["parsePercent \"8,555\""] = parsePercent("8,555");
const huge = calcHpp({
	...base,
	materials: [{
		name: "x",
		pricePerUnit: 1e12,
		priceUnit: "pcs",
		qty: 1e9,
		qtyUnit: "pcs",
		wasteBp: 0
	}]
});
edge["calcHpp Rp1T x 1e9 (melebihi MAX_SAFE_INTEGER?)"] = {
	hpp: huge.hpp,
	safe: Number.isSafeInteger(huge.hpp),
	exact: huge.exact.hpp.toString()
};
let sweepN = 0;
let sweepBad = [];
let maxOver = 0;
let seed = 42;
const rnd01 = () => (seed = (seed * 0x41c64e6d + 12345) % 2 ** 31) / 2 ** 31;
for (let i = 0; i < 2e4; i++) {
	const hpp = Math.floor(rnd01() * 2e6) + 1;
	const fees = {
		feeBp: Math.floor(rnd01() * 1500),
		voucherBp: Math.floor(rnd01() * 500),
		discountBp: Math.floor(rnd01() * 3e3),
		serviceFeeRp: Math.floor(rnd01() * 5e3),
		shippingSubsidyRp: Math.floor(rnd01() * 1e4)
	};
	const tax = rnd01() < .5 ? 50 : 0;
	const mbp = Math.floor(rnd01() * 6e3);
	const mode = [
		"none",
		"r500",
		"r1000",
		"psych"
	][i % 4];
	const r = channelPrice({
		hpp,
		fees,
		taxBp: tax,
		target: {
			kind: "margin",
			bp: mbp
		}
	});
	if (!r.ok) continue;
	sweepN++;
	const rounded = roundPrice(r.value.price, mode);
	const exactMarginBp = channelBreakdown(rounded, hpp, fees, tax).exactProfit.div(rounded).times(1e4).toNumber();
	if (exactMarginBp < mbp - 1e-9) sweepBad.push({
		hpp,
		fees,
		tax,
		mbp,
		mode,
		price: r.value.price,
		rounded,
		exactMarginBp
	});
	if (mode === "none") maxOver = Math.max(maxOver, exactMarginBp - mbp);
}
console.log(`Sweep ${sweepN} kombinasi: margin < target = ${sweepBad.length}; kelebihan margin maks (tanpa pembulatan mode) = ${maxOver.toFixed(4)} bp`);
for (const [k, v] of Object.entries(edge)) console.log(`  ${k}:`, JSON.stringify(v));
fs.mkdirSync("audit-artifacts", { recursive: true });
fs.writeFileSync("audit-artifacts/compare.json", JSON.stringify({
	report,
	mismatches,
	rounding: rnd,
	edge,
	sweep: {
		n: sweepN,
		bad: sweepBad.slice(0, 20),
		badCount: sweepBad.length,
		maxOverBp: maxOver
	}
}, null, 2));
console.log(`\nSELISIH skenario: ${mismatches}`);
export {};
