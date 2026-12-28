// Demos on the Giggaboo page: the file sizes, the offline copy, the
// controller and the Mahjong deal. Without JavaScript the page shows a
// finished example of each, and the buttons and sliders stay hidden.
(function () {
    const lessMotion = matchMedia("(prefers-reduced-motion: reduce)");

    document.querySelectorAll("[data-needs-js]").forEach((el) => {
        el.hidden = false;
    });

    /* ---------- One game, one file: look up a game's size ---------- */

    function setUpSizes(demo) {
        const chart = demo.querySelector(".sizes");
        const bars = Array.from(chart.children);
        const slider = document.getElementById("size-slider");
        const link = demo.querySelector(".size-game");
        const picture = link.querySelector("img");
        const name = link.querySelector("strong");
        const size = demo.querySelector('[data-out="size"]');
        let current = null;

        function pick(index) {
            const bar = bars[index];
            if (!bar || bar === current) return;
            if (current) current.classList.remove("is-picked");
            bar.classList.add("is-picked");
            current = bar;

            const game = bar.dataset.game;
            const title = "Neon " + game[0].toUpperCase() + game.slice(1);
            const kilobytes = bar.style.getPropertyValue("--kb").trim() + " KB";
            link.href = `https://iamgnu.github.io/giggaboo/neon-${game}/`;
            picture.src = `/resources/games/neon-${game}.svg`;
            name.textContent = title;
            size.textContent = kilobytes;
            slider.value = index;
            slider.setAttribute("aria-valuetext", `${title}, ${kilobytes}`);
        }

        slider.addEventListener("input", () => pick(Number(slider.value)));

        // Pointing at the bars, or sliding a finger over them, does the same.
        // The empty space above them doesn't count, so the pointer can get to
        // the game's link without picking other games on the way.
        // A mouse has to rest on a bar for a moment, for the same reason.
        let rest = 0;
        function pickUnder(event) {
            clearTimeout(rest);
            const box = chart.getBoundingClientRect();
            if (event.clientY < box.bottom - box.height * 0.34) return;
            const index = Math.floor((event.clientX - box.left) / box.width * bars.length);
            if (event.type === "pointermove" && event.pointerType === "mouse") {
                rest = setTimeout(() => pick(index), 60);
            } else {
                pick(index);
            }
        }
        chart.addEventListener("pointermove", pickUnder);
        chart.addEventListener("pointerdown", pickUnder);
        chart.addEventListener("pointerleave", () => clearTimeout(rest));

        // The page starts on the largest file: make that the current one.
        pick(Number(slider.value));
    }

    /* ---------- Fresh when online, saved when not ---------- */

    // Seconds until the network answers and until the game opens. Only the 4
    // comes from sw.js, the rest are examples.
    const CONNECTIONS = {
        online: {
            answer: 0.4,
            opens: 0.4,
            title: "Newest version",
            text: "The network answers first. The saved copy is updated at the same time.",
        },
        slow: {
            answer: 5.4,
            opens: 4,
            title: "Saved copy",
            text: "Four seconds is long enough to wait. The late answer is still kept for next time.",
        },
        offline: {
            answer: 0.2,
            opens: 0.2,
            title: "Saved copy",
            text: "The request fails at once, so there is nothing to wait for.",
        },
    };

    function setUpConnection(demo) {
        const buttons = demo.querySelectorAll("[data-connection]");
        const waited = demo.querySelector('[data-out="waited"]');
        const say = document.getElementById("net-say");
        let frame = 0;

        function show(connection, seconds) {
            const opened = seconds >= connection.opens;
            demo.style.setProperty("--now", Math.min(seconds, connection.answer));
            demo.classList.toggle("is-waiting", !opened);
            demo.classList.toggle("is-answered", seconds >= connection.answer);
            waited.textContent = seconds.toFixed(1);
            if (opened && !say.textContent) say.textContent = `${connection.title}. ${connection.text}`;
        }

        function run(name) {
            const connection = CONNECTIONS[name];
            const end = Math.max(connection.answer, connection.opens);
            cancelAnimationFrame(frame);
            demo.dataset.now = name;
            demo.style.setProperty("--answer", connection.answer);
            demo.style.setProperty("--opens", connection.opens);
            demo.querySelectorAll('[data-out="title"]').forEach((el) => {
                el.textContent = connection.title;
            });
            demo.querySelector('[data-out="text"]').textContent = connection.text;
            say.textContent = "";

            // With less motion, go straight to the result.
            if (lessMotion.matches) {
                show(connection, end);
                return;
            }
            const start = performance.now();
            (function tick(now) {
                const seconds = Math.max(0, now - start) / 1000;
                show(connection, Math.min(seconds, end));
                if (seconds < end) frame = requestAnimationFrame(tick);
            })(start);
        }

        buttons.forEach((button) => {
            button.addEventListener("click", () => {
                buttons.forEach((other) => {
                    other.setAttribute("aria-pressed", String(other === button));
                });
                run(button.dataset.connection);
            });
        });
    }

    /* ---------- Controllers that mix up their buttons ---------- */

    // The usual ("standard") order of buttons in a browser.
    const BUTTON_NAMES = ["A", "B", "X", "Y", "L1", "R1", "L2", "R2", "Select", "Start",
        "L3", "R3", "Up", "Down", "Left", "Right", "Home"];

    // From the script at the top of every Giggaboo game: usual button i is
    // the Android pad's button ANDROID_ORDER[i]. Its Home button is 12.
    const ANDROID_ORDER = [0, 1, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14];

    function isDown(button) {
        return Boolean(button && (button.pressed || button.value > 0.5));
    }

    // Which buttons are down, and what a game sees with and without the fix.
    function readPad(pad) {
        const sent = pad.buttons.map((button, i) => (isDown(button) ? i : -1)).filter((i) => i >= 0);
        const result = {
            sent: sent.map((i) => "button " + i),
            plain: sent.map((i) => BUTTON_NAMES[i]).filter(Boolean),
            fixed: sent.slice(),
            layout: pad.mapping === "standard" ? "standard" : "unknown",
        };

        if (pad.mapping !== "standard" && pad.buttons.length >= 15 && /2563|shanwan|android/i.test(pad.id)) {
            // The D-pad arrives as two axes, which a game reading buttons never sees.
            const across = pad.axes.length >= 8 ? pad.axes[6] : 0;
            const down = pad.axes.length >= 8 ? pad.axes[7] : 0;
            if (across) result.sent.push("axis 6");
            if (down) result.sent.push("axis 7");

            result.layout = "android";
            result.fixed = ANDROID_ORDER.map((from, i) => (sent.includes(from) ? i : -1)).filter((i) => i >= 0);
            if (down < -0.5) result.fixed.push(12);
            if (down > 0.5) result.fixed.push(13);
            if (across < -0.5) result.fixed.push(14);
            if (across > 0.5) result.fixed.push(15);
            if (sent.includes(12)) result.fixed.push(16);
        }
        result.fixed = result.fixed.map((i) => BUTTON_NAMES[i]).filter(Boolean);
        return result;
    }

    function setUpController(demo) {
        const keys = Array.from(demo.querySelectorAll("[data-button]"));
        const sticks = demo.querySelectorAll(".pad-stick");
        const status = demo.querySelector('[data-out="pad"]');
        const say = document.getElementById("pad-say");
        const idleText = status.textContent;
        let connected = null;
        let inView = false;
        let frame = 0;
        let lastShown = "";

        function show(pad) {
            const read = readPad(pad);
            const down = read.sent.length > 0;
            // Nothing is held: the lights go out, the last reading stays.
            keys.forEach((key) => {
                const name = key.dataset.button;
                const pressed = read.fixed.includes(name);
                key.classList.toggle("is-pressed", pressed);
                key.classList.toggle("is-mistaken", read.plain.includes(name) && !pressed);
            });
            const reading = read.sent.join(", ");
            if (!down || reading === lastShown) {
                if (!down) lastShown = "";
                return;
            }
            lastShown = reading;

            const sent = reading[0].toUpperCase() + reading.slice(1);
            const plain = read.plain.join(", ") || "Nothing";
            // R2 is the menu button in every game, so a game gets Esc instead.
            const fixed = read.fixed.map((name) => (name === "R2" && read.layout !== "unknown" ? "Esc" : name)).join(", ") || "Nothing";
            demo.querySelector('[data-out="sent"]').textContent = sent;
            demo.querySelector('[data-out="plain"]').textContent = plain;
            demo.querySelector('[data-out="fixed"]').textContent = fixed;
            say.textContent = `${sent}. Without the fix: ${plain}. With the fix: ${fixed}.`;
        }

        // The on-screen pad pretends to be a low-cost Android one and goes
        // through the same code as a real controller.
        function press(name) {
            const i = BUTTON_NAMES.indexOf(name);
            const axes = [0, 0, 0, 0, 0, 0, 0, 0];
            const buttons = Array.from({ length: 15 }, () => ({ pressed: false, value: 0 }));
            if (i === 12 || i === 13) axes[7] = i === 12 ? -1 : 1;
            else if (i === 14 || i === 15) axes[6] = i === 14 ? -1 : 1;
            else buttons[ANDROID_ORDER[i]] = { pressed: true, value: 1 };
            lastShown = "";
            show({ id: "Android pad on this page", mapping: "", buttons, axes });
        }

        keys.forEach((key) => {
            key.disabled = false;
            key.addEventListener("click", () => press(key.dataset.button));
        });

        // A real controller. Browsers only reveal one after a button press.
        function findPad() {
            const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
            return pads.find((pad) => pad && pad.connected) || null;
        }

        function tick() {
            frame = 0;
            const pad = findPad();
            if (!pad) {
                connected = null;
                status.textContent = idleText;
                demo.classList.remove("has-pad");
                return;
            }
            if (pad.id !== connected) {
                connected = pad.id;
                const layouts = {
                    standard: "Controller connected. It already uses the usual order, so only R2 changes.",
                    android: "Controller connected. This one mixes up its buttons, so the fix is on.",
                    unknown: "Controller connected. Its layout isn't one the fix knows, so nothing is changed.",
                };
                status.textContent = layouts[readPad(pad).layout];
                demo.classList.add("has-pad");
            }
            show(pad);
            sticks.forEach((stick, i) => {
                stick.style.setProperty("--x", pad.axes[i * 2] || 0);
                stick.style.setProperty("--y", pad.axes[i * 2 + 1] || 0);
            });
            if (inView) frame = requestAnimationFrame(tick);
        }

        function start() {
            if (!frame) frame = requestAnimationFrame(tick);
        }

        addEventListener("gamepadconnected", start);
        addEventListener("gamepaddisconnected", start);

        // Only read the controller while the demo is on screen.
        new IntersectionObserver((entries) => {
            inView = entries[entries.length - 1].isIntersecting;
            if (inView && findPad()) start();
        }).observe(demo);
    }

    /* ---------- Mahjong, dealt backwards ---------- */

    function shuffled(list) {
        const copy = list.slice();
        for (let i = copy.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [copy[i], copy[j]] = [copy[j], copy[i]];
        }
        return copy;
    }

    // The rules of buildOrder() and placeable() in neon-mahjong/index.html,
    // for the small board on this page. A tile covers two steps each way.
    function dealBackwards(spots) {
        const links = spots.map((spot) => {
            const near = spots.map((other, i) => ({ i, z: other.z, dx: other.x - spot.x, dy: other.y - spot.y }))
                .filter((other) => Math.abs(other.dy) < 2);
            const over = near.filter((other) => Math.abs(other.dx) < 2);
            const beside = near.filter((other) => other.z === spot.z);
            return {
                above: over.filter((other) => other.z > spot.z).map((other) => other.i),
                below: over.filter((other) => other.z < spot.z).map((other) => other.i),
                left: beside.filter((other) => other.dx === -2).map((other) => other.i),
                right: beside.filter((other) => other.dx === 2).map((other) => other.i),
            };
        });

        // An empty spot between two tiles of a row could never be filled.
        function leavesGap(side, start, placed) {
            const todo = links[start][side].filter((i) => !placed.has(i));
            const seen = new Set();
            while (todo.length) {
                const i = todo.pop();
                if (seen.has(i)) continue;
                seen.add(i);
                for (const next of links[i][side]) {
                    if (placed.has(next)) return true;
                    todo.push(next);
                }
            }
            return false;
        }

        // Nothing on top and one side open: a tile that could be taken again.
        function isFree(i, placed) {
            const taken = (j) => placed.has(j);
            return !links[i].above.some(taken) && !(links[i].left.some(taken) && links[i].right.some(taken));
        }

        function fits(i, placed) {
            return !placed.has(i) && links[i].below.every((j) => placed.has(j)) && isFree(i, placed)
                && !leavesGap("left", i, placed) && !leavesGap("right", i, placed);
        }

        for (;;) {
            const placed = new Set();
            const pairs = [];
            while (placed.size < spots.length) {
                const open = shuffled(spots.map((spot, i) => i).filter((i) => fits(i, placed)));
                let pair = null;
                for (const a of open) {
                    placed.add(a);
                    const b = open.find((other) => fits(other, placed) && isFree(a, new Set(placed).add(other)));
                    placed.delete(a);
                    if (b !== undefined) {
                        pair = [a, b];
                        break;
                    }
                }
                if (!pair) break; // a dead end: start again with an empty table
                pair.forEach((i) => placed.add(i));
                pairs.push(pair);
            }
            if (placed.size === spots.length) return pairs;
        }
    }

    function setUpTable(demo) {
        const tiles = Array.from(demo.querySelectorAll(".piece"));
        const spots = tiles.map((tile) => ({ x: Number(tile.dataset.x), y: Number(tile.dataset.y), z: Number(tile.dataset.z) }));
        const shapes = Array.from(new Set(tiles.map((tile) => tile.dataset.shape)));
        const slider = document.getElementById("pair-slider");
        const picture = demo.querySelector("svg");
        const count = demo.querySelector('[data-out="pairs"]');
        const say = document.getElementById("pair-say");
        const all = tiles.length / 2;
        let timer = 0;

        // Show the first so many pairs of the deal.
        function show(pairs) {
            tiles.forEach((tile) => {
                const pair = Number(tile.dataset.pair);
                tile.classList.toggle("is-away", pair > pairs);
                tile.classList.toggle("is-next", pair === pairs);
            });
            picture.setAttribute("aria-label", pairs
                ? `${pairs * 2} Mahjong tiles on the table, with the next pair to take marked by a white edge`
                : "An empty Mahjong table");
            count.textContent = `${pairs} of ${all}`;
            slider.value = pairs;
            slider.setAttribute("aria-valuetext", `${pairs} of ${all} pairs on the table`);
        }

        function deal() {
            const pairShapes = shuffled(shapes.concat(shapes));
            dealBackwards(spots).forEach((pair, step) => {
                pair.forEach((i) => {
                    tiles[i].dataset.pair = step + 1;
                    tiles[i].dataset.shape = pairShapes[step];
                    tiles[i].querySelector("use:last-child").setAttribute("href", "#shape-" + pairShapes[step]);
                });
            });
        }

        // Lay down or take away one pair after another.
        function play(from, to, done) {
            clearInterval(timer);
            say.textContent = "";
            let pairs = lessMotion.matches ? to : from;
            show(pairs);
            const step = () => {
                if (pairs === to) {
                    clearInterval(timer);
                    say.textContent = done;
                    return;
                }
                pairs += Math.sign(to - pairs);
                show(pairs);
            };
            timer = setInterval(step, 280);
        }

        slider.addEventListener("input", () => {
            clearInterval(timer);
            show(Number(slider.value));
        });
        demo.querySelector('[data-do="deal"]').addEventListener("click", () => {
            deal();
            play(0, all, `A new board is on the table: ${all} pairs.`);
        });
        demo.querySelector('[data-do="clear"]').addEventListener("click", () => {
            const now = Number(slider.value);
            play(now || all, 0, "Every pair is gone. The table is empty.");
        });

        show(Number(slider.value));
    }

    setUpSizes(document.getElementById("sizes-demo"));
    setUpConnection(document.getElementById("net-demo"));
    setUpController(document.getElementById("pad-demo"));
    setUpTable(document.getElementById("table-demo"));
})();
