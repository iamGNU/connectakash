// The drone mesh demo on the home page: a simplified model, not a real network.
// The land is a picture made by tools/land.py; this file knows its shape.
(function () {
    const tile = document.querySelector(".t-mesh");
    if (!tile) return;

    const find = (selector) => tile.querySelector(selector);
    const stage = find(".mesh-stage");
    const canvas = find("canvas");
    const said = find("[data-mesh-say]");
    const live = find("[data-mesh-live]");
    const c = canvas.getContext("2d");
    const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const [TEAL, LAMP, OFF] = ["", "-lamp", "-off"].map((end) => getComputedStyle(tile).getPropertyValue("--mesh" + end).trim());

    /* ---------- The model ---------- */

    // x runs left to right, y up, z away from you. No real units.
    const REACH = 3.7;  // how far apart two drones can be and still talk
    const STATION = { name: "S", x: -4.35, y: 0.95, z: 1.3, on: true, ring: 0 };
    // The two pictures of the land and the camera of each, as in land.py.
    const VIEWS = {
        wide: { w: 1120, x: 548, f: 1150, up: 4, back: 9, top: -36, size: 1 },
        tall: { w: 366, x: 184, f: 561, up: 13.6, back: 14, top: -240, size: 0.62 },
    };

    // height() in land.py: a ridge and some gentle ground.
    function ground(x, z) {
        const crest = 1.05 + 0.5 * Math.sin(z * 0.75 - 0.6);
        const rise = clamp(0, (z - 0.3) / 3.6, 1);
        const top = 2.05 * rise * rise * (3 - 2 * rise) * (1 + 0.09 * Math.sin(z * 2.2 + 1));
        const off = (x - crest) / (x < crest ? 1.2 : 0.8);
        return top * Math.exp(-off * off) + 0.12 + 0.12 * Math.sin(x * 1.3 + z) * Math.cos(z * 1.1 - x * 0.4);
    }

    // toX, toY: where it is going. lift: 0 on the ground, 1 in the air.
    const drones = [...stage.querySelectorAll("[data-drone]")].map((button, i) => {
        const [x, y, z] = button.dataset.at.split(" ").map(Number);
        return { name: button.dataset.drone, button, home: [x, y], x, y, z, toX: x, toY: y, on: true, lift: 1, lean: 0, ring: 0, beat: i * 1.7 };
    });
    const sender = drones[5];
    const nodes = [STATION, ...drones];

    // Every pair. show and lead fade the plain line and the route line.
    const links = nodes.flatMap((a, i) => nodes.slice(i + 1).map((b) => ({ a, b, show: 0, lead: 0, wait: 0 })));
    // The same pairs in both directions.
    const ways = links.flatMap((link) => [[link.a, link.b, link], [link.b, link.a, link]]);

    const clamp = (low, value, high) => Math.max(low, Math.min(high, value));
    const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

    // Where between a and b the hill begins (0 to 1), or 0 if the view is free.
    function blocked(a, b) {
        for (let i = 1; i < 24; i++) {
            const t = i / 24;
            const x = a.x + (b.x - a.x) * t;
            const z = a.z + (b.z - a.z) * t;
            if (a.y + (b.y - a.y) * t < ground(x, z)) return t;
        }
        return 0;
    }

    let route = [];  // from the sender to the station, empty when there is no way

    // Who can talk to whom, then the best next step from every node towards the
    // station: fewest hops first, then the shortest links.
    function solve() {
        links.forEach((link) => {
            link.length = distance(link.a, link.b);
            link.up = link.a.on && link.b.on && link.length < REACH && !blocked(link.a, link.b);
        });
        nodes.forEach((node) => {
            node.cost = node === STATION ? 0 : Infinity;
            node.next = null;
        });
        nodes.forEach(() => ways.forEach(([from, to, link]) => {
            const cost = to.cost + 1000 + link.length ** 2;
            if (!link.up || cost >= from.cost) return;
            from.cost = cost;
            from.next = to;
        }));
        route = [];
        for (let node = sender.next && sender; node; node = node.next) route.push(node);
        links.forEach((link) => {
            const [i, j] = [route.indexOf(link.a), route.indexOf(link.b)];
            const onRoute = i >= 0 && j >= 0 && Math.abs(i - j) === 1;
            // A new route lights up hop by hop.
            if (onRoute && !link.onRoute) link.wait = Math.min(i, j) * 0.16;
            link.onRoute = onRoute;
        });
    }

    /* ---------- The line of text ---------- */

    const and = new Intl.ListFormat("en-GB");
    const relays = () => and.format(route.slice(1, -1).map((node) => node.name));

    function describe() {
        if (!sender.on) return "Drone F is off, so there is nothing to send.";
        if (route.length === 2) return "1 hop: drone F reaches the ground station by itself.";
        if (route.length) return `${route.length - 1} hops to the ground station, through ${relays()}.`;

        const reached = new Set([sender]);
        nodes.forEach(() => ways.forEach(([from, to, link]) => link.up && reached.has(from) && reached.add(to)));
        const last = [...reached].sort((a, b) => distance(a, STATION) - distance(b, STATION))[0];
        if (last !== sender) return `No route: the data gets as far as drone ${last.name}.`;
        if (reached.size > 1) return "No route: nobody near drone F can reach the ground station.";
        const near = nodes.some((node) => node !== sender && node.on && distance(node, sender) < REACH);
        return near ? "No route: the hill is in the way of drone F." : "No route: nobody is in range of drone F.";
    }

    let state;            // what describe() last said
    let touched = false;  // the visitor has taken over
    let timer;

    // For screen readers: once it has settled, never during a drag.
    function tell() {
        clearTimeout(timer);
        timer = setTimeout(() => {
            const text = said.textContent;
            if (touched && live.textContent !== text && !drones.some((drone) => drone.held)) live.textContent = text;
        }, 800);
    }

    function say(text) {
        if (said.textContent === text) return;
        said.textContent = text;
        said.classList.toggle("is-down", !route.length);
        tell();
    }

    function turn(drone, on) {
        drone.on = on;
        drone.button.setAttribute("aria-checked", on);
    }

    function flip(drone) {
        const before = state;
        turn(drone, !drone.on);
        solve();
        let now = state = describe();
        if (route.length && now === before) now = "The route stays the same.";
        else if (route.length > 2 && !drone.on) now = `The data now goes round by ${relays()}.`;
        say(drone === sender && !drone.on ? now : `Drone ${drone.name} is ${drone.on ? "back on" : "off"}. ${now}`);
        wake();
    }

    function review() {
        solve();
        const now = describe();
        if (now !== state) say(state = now);
    }

    /* ---------- From the model to the screen ---------- */

    let view = VIEWS.wide;
    let zoom = 1;
    let textEdge = [0, 0];  // right and bottom edge of the text over the sky

    const scaleAt = (z) => view.f / (z + view.back) * zoom;
    const screenX = (x, z) => view.x * zoom + x * scaleAt(z);
    const screenY = (y, z) => view.top * zoom + (view.up - y) * scaleAt(z);

    // Keeps a drone above the ground, inside the picture and out of the text.
    function aim(drone, x, y) {
        const s = scaleAt(drone.z);
        const at = (screen) => (screen - view.x * zoom) / s;
        const edge = 60 * view.size;
        drone.toX = clamp(at(edge), x, at(view.w * zoom - edge));
        const roof = screenX(drone.toX, drone.z) < textEdge[0] ? textEdge[1] : 0;
        const highest = view.up - (roof + 28 - view.top * zoom) / s;
        drone.toY = Math.max(ground(drone.toX, drone.z) + 0.45, Math.min(highest, y));
    }

    function measure() {
        const box = stage.getBoundingClientRect();
        const text = find(".mesh-text").getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        view = box.width > box.height * 1.6 ? VIEWS.wide : VIEWS.tall;
        zoom = box.width / view.w;
        textEdge = [text.right - box.left + 24, Math.max(0, text.bottom - box.top)];
        canvas.width = Math.round(box.width * dpr);
        canvas.height = Math.round(box.height * dpr);
        c.setTransform(dpr, 0, 0, dpr, 0, 0);
        // A drone moved on a wide screen can be outside the picture on a narrow one.
        if (touched) drones.forEach((drone) => aim(drone, drone.toX, drone.toY));
        find(".mesh-station").style.transform = `translate(${screenX(STATION.x, STATION.z)}px, ${screenY(0, STATION.z)}px)`;
        draw();
        wake();
    }

    /* ---------- Drawing ---------- */

    function pen(color, width, alpha = 1, dash = []) {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.globalAlpha = alpha;
        c.setLineDash(dash);
    }

    function line(x1, y1, x2, y2) {
        c.beginPath();
        c.moveTo(x1, y1);
        c.lineTo(x2, y2);
        c.stroke();
    }

    // Filled when it gets a colour, otherwise drawn with the pen.
    function oval(x, y, rx, ry, color, alpha = 1) {
        c.beginPath();
        c.ellipse(x, y, rx, ry, 0, 0, 7);
        if (!color) return c.stroke();
        c.fillStyle = color;
        c.globalAlpha = alpha;
        c.fill();
    }

    function glow(x, y, radius, color, alpha, flat = 1) {
        const light = c.createRadialGradient(0, 0, 0, 0, 0, radius);
        light.addColorStop(0, color);
        light.addColorStop(1, "transparent");
        c.save();
        c.translate(x, y);
        c.scale(1, flat);
        c.globalAlpha = alpha;
        c.fillStyle = light;
        c.fillRect(-radius, -radius, radius * 2, radius * 2);
        c.restore();
    }

    function drawShadow(drone) {
        const s = scaleAt(drone.z);
        const y = screenY(ground(drone.x, drone.z), drone.z);
        const high = Math.min(1, (y - drone.sy) / s / 3);
        glow(drone.sx, y, s * (0.39 + high * 0.24), "#000", 0.95 - high * 0.35, 0.36);
        pen(TEAL, 1, 0.38 * drone.lift, [1.5, 4]);
        line(drone.sx, drone.sy, drone.sx, y);
        pen(TEAL, 1, 0.38 * drone.lift);
        oval(drone.sx, y, s * 0.07, s * 0.026);
    }

    function drawRotor(x, y, drone) {
        pen(drone.on ? "#d4fffc" : OFF, 1.2);
        if (drone.lift < 0.1) return line(x - 11, y + 1.5, x + 11, y - 1.5);
        oval(x, y, 13, 4.2, TEAL, 0.2);
        pen("#d4fffc", 0.7, 0.55);
        oval(x, y, 13, 4.2);
        const dx = Math.cos(drone.beat * 9 + x) * 12;
        const dy = Math.sin(drone.beat * 9 + x) * 3.6;
        line(x - dx, y - dy, x + dx, y + dy);
    }

    function drawDrone(drone) {
        const { on, sx, sy } = drone;
        const size = view.size * zoom * scaleAt(drone.z) / scaleAt(2.2);
        const lamp = !on ? OFF : drone === sender ? LAMP : TEAL;
        if (on) glow(sx, sy, 42 * size, lamp, 0.3);
        c.save();
        c.translate(sx, sy);
        c.rotate(drone.lean);
        c.scale(size, size);
        c.lineCap = "round";
        drawRotor(-19, -11, drone);
        drawRotor(19, -11, drone);
        // Arms and feet: dark first, then the light along their top edge.
        [["#0b1719", 4.6, 0], [on ? "#8fc9c9" : "#56696b", 1.6, -1]].forEach(([color, width, up]) => [-1, 1].forEach((side) => {
            pen(color, width);
            line(side * 5, up, side * 19, up - 6);
            line(side * 6, up, side * 25, up + 4);
            pen(color, width * 0.6);
            line(side * 6, 4, side * 9, 11);
            line(side * 5, 11, side * 13, 11);
        }));
        pen("#21393c", 4);
        [[-19, -9], [19, -9], [-25, 1], [25, 1]].forEach(([x, y]) => line(x, y, x, y + 3));
        c.beginPath();
        c.moveTo(-14, 0);
        c.bezierCurveTo(-11, -14, 11, -14, 14, 0);
        c.bezierCurveTo(9, 9, -9, 9, -14, 0);
        const shell = c.createLinearGradient(0, -11, 0, 8);
        [on ? "#c4f5f3" : "#8da0a2", on ? "#46878a" : "#455659", "#1a3437", "#081113"].forEach((color, i) => shell.addColorStop(i / 3, color));
        c.fillStyle = shell;
        c.fill();
        drawRotor(-25, 0, drone);
        drawRotor(25, 0, drone);
        oval(0, 1, 4.8, 4.4, "#040a0b");
        oval(0, 1, 2.6, 2.4, lamp);
        c.restore();
    }

    // The straight way to the station ends at the hill, or where it is too far.
    function drawStraight() {
        if (!sender.on || route.length === 2) return;
        const t = Math.min(blocked(sender, STATION) || 1, REACH / distance(sender, STATION));
        const at = (key) => sender[key] + (STATION[key] - sender[key]) * t;
        const x = screenX(at("x"), at("z"));
        const y = screenY(at("y"), at("z"));
        pen(LAMP, 1.3, 0.6 * sender.lift, [2, 5]);
        line(sender.sx, sender.sy, x, y);
        pen(LAMP, 1.8, sender.lift);
        line(x - 4, y - 4, x + 4, y + 4);
        line(x - 4, y + 4, x + 4, y - 4);
    }

    function drawLink({ a, b, length, show, lead }) {
        const ends = [a.sx, a.sy, b.sx, b.sy];
        // Fainter when the two are nearly too far apart.
        const slack = clamp(0, (REACH - length) * 2.5, 1);
        pen(TEAL, 1.2, show * (1 - lead) * (0.22 + 0.2 * slack), [5, 5]);
        line(...ends);
        if (!lead) return;
        pen(TEAL, 9 * view.size, lead * 0.16);
        line(...ends);
        pen(TEAL, 2.4, lead);
        line(...ends);
    }

    function drawPacket({ from, to, t, alpha }) {
        const ease = t * t * (3 - 2 * t);
        const tail = Math.max(0, ease - 0.16);
        const x = (u) => from.sx + (to.sx - from.sx) * u;
        const y = (u) => from.sy + (to.sy - from.sy) * u;
        const r = 3 + view.size;
        pen(LAMP, r, alpha * 0.45);
        line(x(tail), y(tail), x(ease), y(ease));
        glow(x(ease), y(ease), r * 4.5, LAMP, alpha * 0.6);
        oval(x(ease), y(ease), r, r, "#ffe6c4", alpha);
    }

    // A packet has just arrived here. ring: 1, fading to 0.
    function drawRing(node) {
        const r = scaleAt(node.z) * (0.52 - node.ring * 0.4);
        pen(LAMP, 1.5, node.ring * 0.8);
        oval(node.sx, node.sy, r, node === STATION ? r : r * 0.5);
    }

    const farFirst = [...drones].sort((a, b) => b.z - a.z);

    function draw() {
        c.clearRect(0, 0, canvas.width, canvas.height);
        STATION.sx = screenX(STATION.x, STATION.z);
        STATION.sy = screenY(STATION.y, STATION.z);
        drones.forEach((drone) => {
            const low = ground(drone.x, drone.z) + 0.1;
            const y = low + (drone.y - low) * drone.lift;
            drone.sx = screenX(drone.x, drone.z);
            drone.sy = screenY(y + Math.sin(drone.beat * 1.3) * 0.022 * drone.lift, drone.z);
            // The button follows, but not the hovering: it would never rest.
            drone.button.style.transform = `translate(${drone.sx.toFixed(1)}px, ${screenY(y, drone.z).toFixed(1)}px)`;
        });
        farFirst.forEach(drawShadow);
        drawStraight();
        links.forEach(drawLink);
        nodes.forEach(drawRing);
        packets.forEach(drawPacket);
        farFirst.forEach(drawDrone);
    }

    /* ---------- Time ---------- */

    let packets = [];
    let untilNext = 0.8;  // seconds
    let paused = false;
    let visible = false;
    let share = 0;        // how much of the scene is on screen
    let looping = false;
    let last = 0;

    // Plays by itself while most of the scene is on screen: at which second
    // drone C (2) or B (1) goes off or on.
    const scene = [[4, 2], [9.5, 2], [15, 1], [20.5, 1]];
    let clock = 0;

    function glide(value, goal, amount) {
        const next = value + (goal - value) * amount;
        return Math.abs(goal - next) < 0.002 ? goal : next;
    }

    // Moves everything on by dt seconds. True while something still moves.
    function step(dt) {
        const still = lessMotion.matches;
        const ease = (speed) => still ? 1 : 1 - Math.exp(-dt * speed);
        let moved = false;
        let busy = false;

        drones.forEach((drone) => {
            const was = [drone.x, drone.y];
            const goal = drone.on ? 1 : 0;
            drone.x = glide(drone.x, drone.toX, ease(drone.held ? 24 : 5));
            drone.y = glide(drone.y, drone.toY, ease(drone.held ? 24 : 5));
            drone.lift = glide(drone.lift, goal, ease(5));
            const speed = still ? 0 : goal * (drone.x - was[0]) / dt;
            drone.lean = glide(drone.lean, clamp(-0.3, speed * 0.05, 0.3), ease(10));
            moved ||= drone.x !== was[0] || drone.y !== was[1];
            busy ||= drone.lean !== 0 || drone.lift !== goal;
        });
        if (moved) review();

        links.forEach((link) => {
            const show = link.up ? 1 : 0;
            const lead = link.onRoute ? 1 : 0;
            link.wait = still ? 0 : link.wait - dt;
            link.show = glide(link.show, show, ease(9));
            if (link.wait <= 0) link.lead = glide(link.lead, lead, ease(lead ? 12 : 8));
            busy ||= link.show !== show || link.lead !== lead;
        });

        // A packet whose link has gone is lost.
        packets.forEach((packet) => {
            packet.lost ||= !ways.some(([from, to, link]) => link.up && from === packet.from && to === packet.to);
            if (packet.lost) packet.alpha -= dt * 4;
            busy ||= packet.lost;
        });
        packets = packets.filter((packet) => packet.alpha > 0);

        if (still) {
            packets = route.slice(1).map((to, i) => ({ from: route[i], to, t: 0.55, alpha: 1 }));
        } else if (!paused) {
            play(dt);
            busy = true;
        }
        return busy || moved;
    }

    // What moves by itself: hovering, packets and the opening scene.
    function play(dt) {
        if (share >= 0.6) clock += dt;
        drones.forEach((drone) => drone.beat += dt * drone.lift);
        if (!touched && scene.length && clock > scene[0][0]) flip(drones[scene.shift()[1]]);
        untilNext -= dt;
        if (untilNext < 0 && sender.next) {
            untilNext = 1.15;
            packets.push({ from: sender, to: sender.next, t: 0, alpha: 1 });
        }
        packets.forEach((packet) => {
            if (packet.lost) return;
            packet.t += dt / (0.25 + distance(packet.from, packet.to) * 0.17);
            if (packet.t < 1) return;
            packet.from = packet.to;
            packet.from.ring = 1;
            packet.to = packet.from.next;
            packet.t = 0;
        });
        packets = packets.filter((packet) => packet.to);
        nodes.forEach((node) => node.ring = Math.max(0, node.ring - dt * 1.8));
    }

    function frame(now) {
        const dt = clamp(0.001, (now - last) / 1000, 0.05);
        last = now;
        const busy = step(dt);
        draw();
        looping = busy && visible && !document.hidden;
        if (looping) requestAnimationFrame(frame);
    }

    function wake() {
        if (looping || !visible || document.hidden) return;
        looping = true;
        last = performance.now() - 16;
        requestAnimationFrame(frame);
    }

    /* ---------- The visitor ---------- */

    let dragged = false;  // the click that ends a drag is not a tap

    drones.forEach((drone) => {
        const { button } = drone;
        const hold = (on) => {
            drone.held = on;
            button.classList.toggle("is-held", on);
        };
        let from = null;
        const letGo = () => {
            from = null;
            hold(false);
            tell();
        };

        button.addEventListener("pointerdown", (event) => {
            if (event.button) return;
            touched = true;
            from = { px: event.clientX, py: event.clientY, x: drone.x, y: drone.y };
            button.setPointerCapture(event.pointerId);
        });
        button.addEventListener("pointermove", (event) => {
            if (!from) return;
            if (!event.buttons) return letGo();  // it was let go outside the window
            const dx = event.clientX - from.px;
            const dy = event.clientY - from.py;
            if (!drone.held && Math.hypot(dx, dy) < 6) return;
            hold(true);
            dragged = true;
            aim(drone, from.x + dx / scaleAt(drone.z), from.y - dy / scaleAt(drone.z));
            wake();
        });
        button.addEventListener("pointerup", letGo);
        button.addEventListener("pointercancel", letGo);
        button.addEventListener("focus", () => touched = true);
        button.addEventListener("keydown", (event) => {
            const [right, up] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key] || [];
            if (up === undefined || event.ctrlKey || event.altKey || event.metaKey) return;
            event.preventDefault();
            aim(drone, drone.toX + right / 4, drone.toY + up / 4);
            wake();
        });
    });

    stage.addEventListener("pointerdown", () => dragged = false, true);

    // Tap a drone (or Enter, Space): off or on. Tap an empty spot: the nearest
    // flying drone goes there, so nobody has to drag.
    stage.addEventListener("click", (event) => {
        if (dragged && event.detail) return;
        touched = true;
        const tapped = drones.find((drone) => drone.button.contains(event.target));
        if (tapped) return flip(tapped);
        const box = stage.getBoundingClientRect();
        const x = event.clientX - box.left;
        const y = event.clientY - box.top;
        const away = (drone) => drone.on ? Math.hypot(drone.sx - x, drone.sy - y) : Infinity;
        const drone = [...drones].sort((a, b) => away(a) - away(b))[0];
        if (!drone.on) return;
        const s = scaleAt(drone.z);
        aim(drone, (x - view.x * zoom) / s, view.up - (y - view.top * zoom) / s);
        wake();
    });

    find("[data-mesh-pause]").addEventListener("click", (event) => {
        paused = !paused;
        event.target.textContent = paused ? "Play" : "Pause";
        wake();
    });

    find("[data-mesh-again]").addEventListener("click", () => {
        touched = true;
        drones.forEach((drone) => {
            [drone.toX, drone.toY] = drone.home;
            turn(drone, true);
        });
        state = "";
        review();
        wake();
    });

    /* ---------- Start ---------- */

    review();
    tile.classList.add("is-live");
    new ResizeObserver(measure).observe(stage);
    new IntersectionObserver((entries) => {
        const entry = entries[entries.length - 1];
        visible = entry.isIntersecting;
        share = entry.intersectionRatio;
        wake();
    }, { threshold: [0.3, 0.6] }).observe(stage);
    document.addEventListener("visibilitychange", wake);
    lessMotion.addEventListener("change", wake);
})();
