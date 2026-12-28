// Checks the simulation in radio.js against the textbook symbol error rates.
// Run: node radio-test.mjs   (no packages needed, about a second)
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const { SCHEMES, sigmaAt, newSymbol, receive, theory, describe } = createRequire(import.meta.url)("../radio.js");

// A fixed series of random numbers (mulberry32), so every run gives the same answer.
function series(seed) {
    return () => {
        seed = (seed + 0x6d2b79f5) | 0;
        let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// The formulas, written out here on their own: nothing shared with radio.js.
// Q(x) by Simpson's rule over the normal density, from x to x + 12.
function Q(x) {
    const steps = 4000;
    const h = 12 / steps;
    let sum = 0;
    for (let k = 0; k <= steps; k++) {
        sum += (k === 0 || k === steps ? 1 : k % 2 ? 4 : 2) * Math.exp(-((x + k * h) ** 2) / 2);
    }
    return sum * h / 3 / Math.sqrt(2 * Math.PI);
}
const TEXTBOOK = {
    bpsk: (snr) => Q(Math.sqrt(2 * snr)),
    qpsk: (snr) => 2 * Q(Math.sqrt(snr)) - Q(Math.sqrt(snr)) ** 2,
    qam: (snr) => 1 - (1 - 1.5 * Q(Math.sqrt(snr / 5))) ** 2,
};

// The formulas themselves, against known points: Q(1.96) = 0.025, and a bit
// error rate of 1 in 100,000 for BPSK at 9.59 dB.
assert.ok(Math.abs(Q(1.959964) - 0.025) < 1e-7);
assert.ok(Math.abs(TEXTBOOK.bpsk(10 ** 0.9588) / 1e-5 - 1) < 0.01);

// The same average energy, 1, for all three.
for (const [key, { i, q, bits }] of Object.entries(SCHEMES)) {
    const mean = (levels) => levels.reduce((sum, level) => sum + level * level, 0) / levels.length;
    assert.ok(Math.abs(mean(i) + mean(q) - 1) < 1e-12, `${key}: energy`);
    assert.equal(i.length * q.length, 2 ** bits, `${key}: points`);
}

const COUNT = 1_000_000;
const symbols = Array.from({ length: COUNT }, ((random) => () => newSymbol(random))(series(2026)));

// The noise is Gaussian: mean 0, variance 1, fourth moment 3, and the two axes
// have nothing to do with each other.
const average = (value) => symbols.reduce((sum, symbol) => sum + value(symbol), 0) / COUNT;
for (const axis of ["ni", "nq"]) {
    assert.ok(Math.abs(average((s) => s[axis])) < 0.004, `${axis}: mean`);
    assert.ok(Math.abs(average((s) => s[axis] ** 2) - 1) < 0.006, `${axis}: variance`);
    assert.ok(Math.abs(average((s) => s[axis] ** 4) - 3) < 0.04, `${axis}: fourth moment`);
}
assert.ok(Math.abs(average((s) => s.ni * s.nq)) < 0.004, "the axes are independent");

console.log(`${COUNT.toLocaleString("en")} symbols each. z: distance from the formula in standard errors.\n`);
console.log("scheme  Es/N0   simulated   textbook    z");
for (const [key, scheme] of Object.entries(SCHEMES)) {
    for (const db of [0, 2, 4, 6, 8, 10, 13, 16]) {
        const expected = TEXTBOOK[key](10 ** (db / 10));
        // Too rare to count in a million: only the formula is compared below.
        if (expected * COUNT >= 25) {
            const sigma = sigmaAt(db);
            const share = symbols.reduce((sum, symbol) => sum + receive(scheme, sigma, symbol).wrong, 0) / COUNT;
            const z = (share - expected) / Math.sqrt(expected * (1 - expected) / COUNT);
            console.log(`${scheme.name.padEnd(6)}  ${String(db).padStart(2)} dB  ${share.toFixed(6)}    ${expected.toFixed(6)}  ${z.toFixed(1).padStart(4)}`);
            assert.ok(Math.abs(z) < 4, `${key} at ${db} dB`);
        }
    }
    // What the tile shows as "by the formula", at every stop of the slider.
    for (let db = 0; db <= 20; db++) {
        const [ours, book] = [theory(scheme, sigmaAt(db)), TEXTBOOK[key](10 ** (db / 10))];
        assert.ok(Math.abs(ours - book) < 1e-9 + book * 1e-5, `${key} formula at ${db} dB: ${ours} ${book}`);
        assert.ok(describe(key, db).length > 20, `${key} sentence at ${db} dB`);
    }
}
console.log("\nAll good.");
