// The demo in the modulation paper's tile: symbols arrive through noise and are
// read back. It simulates white Gaussian noise and has nothing from the paper
// itself. radio-test.mjs checks it against the formulas.
(function () {
    /* ---------- The radio part: no page needed ---------- */

    // A symbol is a point: one level on the I axis, one on the Q axis. The levels
    // are scaled to give all three schemes an average energy of 1 per symbol.
    const TWO = [-1, 1];
    const FOUR = [-3, -1, 1, 3];
    const scaled = (levels, by) => levels.map((level) => level / Math.sqrt(by));
    const SCHEMES = {
        bpsk: { name: "BPSK", bits: 1, i: TWO, q: [0] },
        qpsk: { name: "QPSK", bits: 2, i: scaled(TWO, 2), q: scaled(TWO, 2) },
        qam: { name: "16-QAM", bits: 4, i: scaled(FOUR, 10), q: scaled(FOUR, 10) },
    };

    // Standard deviation of the noise on each axis: Es = 1 and sigma² = N0 / 2.
    const sigmaAt = (db) => Math.sqrt(0.5 / 10 ** (db / 10));

    // What was sent (a and b choose the levels) and the noise it met, two Gaussian
    // numbers (Box-Muller). It can be shown in any scheme and at any dB.
    function newSymbol(random = Math.random) {
        const size = Math.sqrt(-2 * Math.log(1 - random()));
        const turn = 2 * Math.PI * random();
        return { a: random(), b: random(), ni: size * Math.cos(turn), nq: size * Math.sin(turn) };
    }

    // The receiver takes the nearest level on each axis.
    function nearest(levels, value) {
        let best = 0;
        levels.forEach((level, k) => {
            if (Math.abs(level - value) < Math.abs(levels[best] - value)) best = k;
        });
        return best;
    }

    // Where a symbol lands, and whether it is read wrongly.
    function receive(scheme, sigma, symbol) {
        const i = Math.floor(symbol.a * scheme.i.length);
        const q = Math.floor(symbol.b * scheme.q.length);
        const x = scheme.i[i] + sigma * symbol.ni;
        const y = scheme.q[q] + sigma * symbol.nq;
        return { x, y, i, q, wrong: nearest(scheme.i, x) !== i || nearest(scheme.q, y) !== q };
    }

    // The chance that Gaussian noise goes past x (Craig's form of the Q function).
    function tail(x) {
        let sum = 0;
        for (let k = 0.5; k < 32; k++) sum += Math.exp(-x * x / 2 / Math.sin(k * Math.PI / 64) ** 2);
        return sum / 64;
    }

    // Textbook share of wrong symbols. Inner levels can fail on two sides.
    function theory(scheme, sigma) {
        const right = (levels) => (levels.length < 2 ? 1
            : 1 - (2 - 2 / levels.length) * tail((levels[1] - levels[0]) / 2 / sigma));
        return 1 - right(scheme.i) * right(scheme.q);
    }

    // One sentence about the picture, from hardly any errors to too many.
    const SAY = {
        bpsk: [
            "Two groups, far apart. Noise almost never pushes a symbol over the line.",
            "The two groups spread out, and now and then a symbol crosses the line.",
            "Even BPSK slips in this much noise. It still does best of the three.",
        ],
        qpsk: [
            "Four groups with room to spare. At this level, 16-QAM gets some wrong.",
            "The four groups start to touch. BPSK, with only two, still holds here.",
            "The four groups overlap. BPSK, with half the bits, gets far fewer wrong.",
        ],
        qam: [
            "Sixteen small groups, all apart. Nearly every symbol is read right.",
            "The sixteen groups start to touch. Some symbols land in the next box.",
            "The sixteen groups run into each other. QPSK still holds at this level.",
            "Too much noise for 16-QAM. The sixteen groups have become one cloud.",
        ],
    };

    // Follows the formula, not the count, so it stays the same while dots arrive.
    function describe(key, db) {
        const levelOf = (name) => [0.004, 0.06, 0.3].filter((limit) => theory(SCHEMES[name], sigmaAt(db)) >= limit).length;
        if (key === "qpsk" && !levelOf("qam")) return "Four groups with room to spare. This is clean enough for 16-QAM too.";
        return SAY[key][levelOf(key)];
    }

    if (typeof document === "undefined") {
        module.exports = { SCHEMES, sigmaAt, newSymbol, receive, theory, describe };
        return;
    }

    /* ---------- The page part ---------- */

    const tile = document.querySelector(".t-rf");
    const canvas = tile && tile.querySelector("canvas");
    const pen = canvas && canvas.getContext("2d");
    if (!pen || !window.IntersectionObserver || !window.ResizeObserver) return;

    const LAST = 400;        // symbols on the picture, and in the count
    const SENDING = 3200;    // ms for all of them to arrive
    const REACH = 1.55;      // the picture goes from -REACH to REACH on both axes
    // The bits of each level: neighbours differ by one bit (Gray code).
    const GRAY = { 1: [""], 2: ["0", "1"], 4: ["00", "01", "11", "10"] };

    const ui = {};           // the parts with a data-rf name
    tile.querySelectorAll("[data-rf]").forEach((part) => { ui[part.dataset.rf] = part; });
    const buttons = [...tile.querySelectorAll("[data-scheme]")];
    const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");

    let key = "qam";
    let symbols = [];
    let sendingSince = 0;    // 0: nothing on its way
    let sent = 0;            // how many of this lot have arrived
    let begun = false;       // the first lot has been sent
    let onScreen = false;
    let touched = false;     // the visitor pressed or moved something
    let skip = false;        // go straight to the finished picture
    let frame = 0;
    let before = 0;
    let written = 0;
    let dot = 1;             // one CSS pixel on the canvas

    const percent = (part) => (part > 0 && part < 0.001 ? "<0.1" : (part * 100).toFixed(1)) + "%";

    // Every dot glides to where it belongs. A new symbol starts at the point that
    // was sent, and the noise pushes it away. When the scheme or the noise
    // changes, the same dots move on.
    function glide(now) {
        const instant = lessMotion.matches || skip;
        const step = Math.max(0, Math.min(50, now - before));
        const scheme = SCHEMES[key];
        const sigma = sigmaAt(ui.slider.value);
        let moving = false;
        let wrong = 0;

        if (sendingSince) {
            const part = Math.min(1, (now - sendingSince) / SENDING);
            const due = instant ? LAST : Math.round(LAST * part * (2 - part));
            for (; sent < due; sent++) symbols[sent] = newSymbol();
            if (sent >= LAST) sendingSince = 0;
            else moving = true;
        }

        symbols.forEach((symbol) => {
            const spot = receive(scheme, sigma, symbol);
            if (symbol.x === undefined) {
                symbol.x = scheme.i[spot.i];
                symbol.y = scheme.q[spot.q];
                symbol.fresh = 1;
            }
            // Not all at the same speed, or they would move as one block.
            const pull = instant ? 1 : 1 - Math.exp(-step / (70 + 90 * (symbol.b * 16 % 1)));
            symbol.x += (spot.x - symbol.x) * pull;
            symbol.y += (spot.y - symbol.y) * pull;
            symbol.fresh *= 1 - pull;
            if (symbol.fresh > 0.01 || Math.abs(spot.x - symbol.x) + Math.abs(spot.y - symbol.y) > 0.004) moving = true;
            // It becomes a cross when it crosses the line, not before.
            symbol.wrong = spot.wrong &&
                (nearest(scheme.i, symbol.x) !== spot.i || nearest(scheme.q, symbol.y) !== spot.q);
            if (spot.wrong) wrong++;
        });

        before = now;
        draw(scheme);
        if (!moving || now - written > 140) {
            written = now;
            write(scheme, sigma, wrong, !moving);
        }
        return moving;
    }

    function write(scheme, sigma, wrong, settled) {
        const total = symbols.length;
        ui.share.textContent = total ? percent(wrong / total) : "0.0%";
        ui.count.textContent = `${wrong} of the last ${total}`;
        ui.formula.textContent = percent(theory(scheme, sigma));
        const summary = `${scheme.name} at ${ui.db.textContent}: ${wrong} of ${total} symbols read wrongly.`;
        canvas.setAttribute("aria-label", summary);
        // Read out when everything has settled, if the visitor asked for it.
        if (settled && touched) ui.status.textContent = `${summary} ${ui.say.textContent}`;
    }

    function draw(scheme) {
        const size = canvas.width;
        const half = size / 2;
        const at = (value) => half + value / REACH * half;
        const cuts = (levels) => levels.slice(1).map((level, k) => at((level + levels[k]) / 2));
        const [across, down] = [cuts(scheme.i), cuts(scheme.q)];

        const css = getComputedStyle(tile);
        const [ink, label, right, bad] = ["--text", "--text-subtle", "--rf-dot", "--rf-bad"].map((name) => css.getPropertyValue(name).trim());

        pen.clearRect(0, 0, size, size);

        // The boxes a symbol can land in, every second one tinted.
        const [xs, ys] = [[0, ...across, size], [0, ...down, size]];
        pen.fillStyle = right;
        pen.globalAlpha = 0.1;
        xs.forEach((x, k) => ys.forEach((y, m) => {
            if ((k + m) % 2 && x < size && y < size) pen.fillRect(x, y, xs[k + 1] - x, ys[m + 1] - y);
        }));

        const lines = (colour, alpha, width, list) => {
            pen.strokeStyle = colour;
            pen.globalAlpha = alpha;
            pen.lineWidth = width * dot;
            pen.beginPath();
            list.forEach(([x1, y1, x2, y2]) => {
                pen.moveTo(x1, y1);
                pen.lineTo(x2, y2);
            });
            pen.stroke();
        };

        // The axes, then the borders between the boxes.
        lines(ink, 0.22, 1, [[0, half, size, half], [half, 0, half, size]]);
        pen.setLineDash([4 * dot, 4 * dot]);
        lines(right, 0.6, 1, [...across.map((x) => [x, 0, x, size]), ...down.map((y) => [0, y, size, y])]);
        pen.setLineDash([]);

        // Symbols read right, the points that were sent, and symbols read wrongly.
        pen.fillStyle = right;
        symbols.filter((symbol) => !symbol.wrong).forEach((symbol) => {
            pen.globalAlpha = 0.75 + 0.25 * symbol.fresh;
            pen.beginPath();
            pen.arc(at(symbol.x), at(-symbol.y), 2.3 * dot * (1 + symbol.fresh), 0, 7);
            pen.fill();
        });

        const plus = 4 * dot;
        lines(ink, 0.85, 1.5, scheme.i.flatMap((i) => scheme.q.flatMap((q) => {
            const [x, y] = [at(i), at(-q)];
            return [[x - plus, y, x + plus, y], [x, y - plus, x, y + plus]];
        })));

        lines(bad, 1, 1.7, symbols.filter((symbol) => symbol.wrong).flatMap((symbol) => {
            const [x, y, arm] = [at(symbol.x), at(-symbol.y), (3.2 + 2 * symbol.fresh) * dot];
            return [[x - arm, y - arm, x + arm, y + arm], [x - arm, y + arm, x + arm, y - arm]];
        }));

        // The bits a box stands for: first ones at the bottom, the others on the left.
        pen.globalAlpha = 1;
        pen.font = `500 ${11.5 * dot}px Inter, sans-serif`;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        pen.fillStyle = label;
        scheme.i.forEach((i, k) => pen.fillText(GRAY[scheme.i.length][k], at(i), size - 13 * dot));
        scheme.q.forEach((q, k) => pen.fillText(GRAY[scheme.q.length][k], 15 * dot, at(-q)));
    }

    // Draws until everything has settled, then stops.
    function wake() {
        if (frame || !onScreen || document.hidden) return;
        before = performance.now();
        const loop = (now) => {
            frame = glide(now) ? requestAnimationFrame(loop) : 0;
            skip = false;
        };
        frame = requestAnimationFrame(loop);
    }

    // Out of sight: stop. On the way back the finished picture is there.
    function rest() {
        if (!frame) return;
        cancelAnimationFrame(frame);
        frame = 0;
        skip = true;
    }

    function send() {
        sent = 0;
        sendingSince = performance.now();
        wake();
    }

    function settings() {
        const scheme = SCHEMES[key];
        buttons.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.scheme === key)));
        ui.db.textContent = `${ui.slider.value} dB`;
        ui.slider.setAttribute("aria-valuetext", ui.db.textContent);
        ui.slider.style.setProperty("--at", `${ui.slider.value / ui.slider.max * 100}%`);
        ui.bits.textContent = scheme.bits;
        ui.groups.textContent = `${2 ** scheme.bits} groups`;
        ui.say.textContent = describe(key, ui.slider.value);
        wake();
    }

    tile.addEventListener("click", (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        touched = true;
        if (button === ui.again) send();
        else {
            key = button.dataset.scheme;
            settings();
        }
    });
    ui.slider.addEventListener("input", () => {
        touched = true;
        settings();
    });

    new ResizeObserver(([entry]) => {
        dot = Math.min(3, window.devicePixelRatio);
        const size = Math.round(entry.contentRect.width * dot);
        if (!size || size === canvas.width) return;
        canvas.width = canvas.height = size;
        wake();
    }).observe(canvas);

    // The first symbols are sent when a good part of the picture is on screen.
    new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        onScreen = entry.isIntersecting;
        if (!onScreen) rest();
        else if (!begun && entry.intersectionRatio > 0.3) {
            begun = true;
            send();
        } else wake();
    }, { threshold: [0, 0.35] }).observe(canvas);

    document.addEventListener("visibilitychange", () => (document.hidden ? rest() : wake()));

    // The canvas has to be told about a change of theme.
    new MutationObserver(wake).observe(document.documentElement, { attributeFilter: ["data-theme"] });
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", wake);

    tile.classList.add("is-on");
    settings();
})();
