// Demos on the Pigeon page: the steps of a purchase request, the chained
// change log and the device list. Without JavaScript the page shows a still
// picture of each, and the buttons stay hidden.
(function () {
    function showAll(selector) {
        document.querySelectorAll(selector).forEach((el) => {
            el.hidden = false;
        });
    }

    // Only write when the words change, so screen readers don't repeat them.
    function setText(el, text) {
        if (el.textContent !== text) el.textContent = text;
    }

    /* ---------- The life of a purchase request ---------- */

    // A copy of ACTIONS in Pigeon's server/requests.js, for something bought
    // online. Editing details and moving a request to someone else are left out.
    const ACTIONS = {
        withdraw: { who: "owner", from: ["pending", "changes"], to: "cancelled" },
        approve: { who: "approver", from: ["pending"], to: "approved" },
        reject: { who: "approver", from: ["pending"], to: "rejected" },
        "ask-changes": { who: "approver", from: ["pending"], to: "changes" },
        order: { who: "admin", from: ["approved"], to: "ordered" },
        ship: { who: "admin", from: ["ordered"], to: "shipped" },
        arrive: { who: "admin", from: ["ordered", "shipped", "problem"], to: "arrived" },
        handover: { who: "admin", from: ["arrived"], to: "received" },
        confirm: { who: "owner", from: ["arrived"], to: "received" },
        problem: { who: "owner", from: ["arrived", "received"], to: "problem" },
        reorder: { who: "admin", from: ["problem"], to: "approved" },
        hold: { who: "admin", from: ["approved", "ordered", "shipped"], to: "on_hold" },
        resume: { who: "admin", from: ["on_hold"], to: null }, // back to where it was
        cancel: { who: "admin", from: ["approved", "ordered", "shipped", "arrived", "problem", "on_hold"], to: "cancelled" },
        // Not in ACTIONS: the server treats this as an edit by the requester.
        "send-again": { who: "owner", from: ["changes"], to: "pending" },
    };

    // The same words as on the app's buttons.
    const BUTTONS = {
        withdraw: "Withdraw",
        approve: "Approve",
        reject: "Reject",
        "ask-changes": "Ask for changes",
        order: "Mark as ordered",
        ship: "Mark as shipped",
        arrive: "Mark as arrived",
        handover: "Mark as handed over",
        confirm: "I received it",
        problem: "Report a problem",
        reorder: "Order again",
        hold: "Put on hold",
        resume: "Resume",
        cancel: "Cancel request",
        "send-again": "Edit and send again",
    };

    // The step each status is waiting for. It gets the filled button.
    const MAIN = {
        pending: "approve",
        changes: "send-again",
        approved: "order",
        ordered: "ship",
        shipped: "arrive",
        arrived: "confirm",
        problem: "reorder",
        on_hold: "resume",
    };

    const STATUS = {
        pending: ["Waiting for approval.", "The approver decides first."],
        changes: ["Changes asked.", "The requester edits it and sends it again."],
        rejected: ["Rejected.", "The request is closed."],
        approved: ["Approved, to be ordered.", "The admins can see it now and order it."],
        ordered: ["Ordered.", "An admin updates it when it ships."],
        shipped: ["Shipped.", "An admin says when it reaches the office."],
        arrived: ["Arrived at the office.", "The requester has the last word."],
        received: ["Received.", "Done, unless something is wrong with it."],
        problem: ["Problem reported.", "An admin orders it again, or cancels."],
        on_hold: ["On hold.", "Resuming puts it back where it was."],
        cancelled: ["Cancelled.", "The request is closed."],
    };

    // How far along the six steps each status is.
    const REACHED = { pending: 0, changes: 0, rejected: 0, approved: 1, ordered: 2, shipped: 3, arrived: 4, problem: 4, received: 5 };
    const CLOSED = ["rejected", "received", "cancelled"];
    const STUCK = ["rejected", "problem", "on_hold", "cancelled"];

    function setUpFlow(flow) {
        const steps = Array.from(flow.querySelectorAll(".flow-steps li"));
        const people = Array.from(flow.querySelectorAll("[data-person]"));
        const restart = flow.querySelector("[data-restart]");
        const start = { status: "pending", reached: 0, approved: false, heldFrom: null };
        // The page opens one step in, so the bar shows what it is for. "Start
        // again" goes back to the very beginning. The HTML shows the same step.
        let request = { status: "approved", reached: 1, approved: true, heldFrom: null };

        // Admins have no part in a request until it is approved.
        function mayAct(person) {
            return person !== "admin" || request.approved;
        }

        function take(name) {
            const next = { ...request };
            if (name === "hold") next.heldFrom = request.status;
            if (name === "approve") next.approved = true;
            next.status = name === "resume" ? request.heldFrom : ACTIONS[name].to;
            // On hold and cancelled keep the place the request had got to.
            next.reached = REACHED[next.status] ?? request.reached;
            request = next;
        }

        function press(event, name) {
            take(name);
            render();
            // The pressed button is gone, so hand the focus to the next one.
            // Only a key press may scroll the page to it.
            const next = flow.querySelector(".is-main") || restart;
            next.focus({ preventScroll: event.detail > 0 });
        }

        function makeButton(name) {
            const button = document.createElement("button");
            button.type = "button";
            button.className = "demo-key";
            button.classList.toggle("is-main", MAIN[request.status] === name);
            button.textContent = BUTTONS[name];
            button.addEventListener("click", (event) => press(event, name));
            return button;
        }

        function render() {
            const [status, next] = STATUS[request.status];
            setText(flow.querySelector('[data-out="status"]'), status);
            setText(flow.querySelector('[data-out="next"]'), next);
            restart.hidden = request === start;

            steps.forEach((step, index) => {
                const here = index === request.reached;
                step.classList.toggle("is-done", index <= request.reached);
                step.classList.toggle("is-stuck", here && STUCK.includes(request.status));
                if (here) step.setAttribute("aria-current", "step");
                else step.removeAttribute("aria-current");
            });

            people.forEach((person) => {
                const who = person.dataset.person;
                const names = Object.keys(ACTIONS).filter((name) => {
                    const action = ACTIONS[name];
                    return action.who === who && action.from.includes(request.status) && mayAct(who);
                });
                // The main step comes first, like in the app.
                names.sort((a, b) => (b === MAIN[request.status]) - (a === MAIN[request.status]));
                person.classList.toggle("is-turn", names.includes(MAIN[request.status]));

                const keys = document.createElement("div");
                keys.className = "demo-keys";
                if (names.length) {
                    keys.append(...names.map(makeButton));
                } else {
                    const note = document.createElement("p");
                    note.textContent = "Nothing to do right now.";
                    if (CLOSED.includes(request.status)) note.textContent = "Nothing left to do.";
                    if (!mayAct(who)) note.textContent = "Can't see it: it was never approved.";
                    if (!mayAct(who) && !CLOSED.includes(request.status)) note.textContent = "Can't see it until it is approved.";
                    keys.append(note);
                }
                person.replaceChildren(person.querySelector("h4"), keys);
            });
        }

        restart.addEventListener("click", (event) => {
            request = start;
            render();
            flow.querySelector(".is-main").focus({ preventScroll: event.detail > 0 });
        });

        render();
    }

    /* ---------- SHA-256 ---------- */

    async function sha256(text) {
        const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
        return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
    }

    /* ---------- The change log ---------- */

    // The hash of nothing, in front of line 1.
    const GENESIS = "0".repeat(64);

    // Four made-up entries, with the same fields as in Pigeon's log. The order
    // of the fields matters, because the hash is made from the written-out line.
    const LINES = [
        [1797396120000, "requester", "request.created", "Requested #3, a desk"],
        [1797401400000, "approver", "request.approve", "Approved #3"],
        [1797484500000, "admin", "request.order", "Ordered #3 for ₹19,490"],
        [1797565800000, "admin", "request.ship", "Marked as shipped #3"],
    ].map(([at, as, action, text], index) => ({
        seq: index + 1,
        at,
        actor: { name: as, as },
        action,
        targets: ["request:demo"],
        text,
        changes: [],
        note: "",
        prev: GENESIS,
        hash: "",
    }));

    // hashOf() in server/auditlog.js. An entry's own hash isn't part of the sum.
    function hashOf(prev, entry) {
        const { hash, ...rest } = entry;
        return sha256(`${prev}\n${JSON.stringify(rest)}`);
    }

    // Copies the hash above into each line from `first` on, and hashes it again.
    async function rehash(entries, first) {
        for (let i = first; i < entries.length; i++) {
            entries[i].prev = i === 0 ? GENESIS : entries[i - 1].hash;
            entries[i].hash = await hashOf(entries[i].prev, entries[i]);
        }
    }

    // verifyLogFile() in server/auditlog.js. Like there, the first problem ends it.
    async function verify(entries) {
        let prev = GENESIS;
        for (const [index, entry] of entries.entries()) {
            const line = index + 1;
            if (entry.prev !== prev) return { line, kind: "follow", problem: `Line ${line} does not follow the line before it.` };
            if ((await hashOf(prev, entry)) !== entry.hash) return { line, kind: "changed", problem: `Line ${line} was changed after it was written.` };
            prev = entry.hash;
        }
        return null;
    }

    async function setUpLog(demo) {
        const rows = Array.from(demo.querySelectorAll(".log-lines li"));
        const fields = rows.map((row) => row.querySelector("input"));
        const result = demo.querySelector('[data-out="result"]');
        const note = demo.querySelector('[data-out="note"]');
        const next = demo.querySelector("[data-next]");
        const restart = demo.querySelector("[data-restart]");

        await rehash(LINES, 0);
        const written = JSON.stringify(LINES);
        let entries = JSON.parse(written);
        let step; // what the main button does now
        let latest = 0;

        // The hash under a line, and the one that should match it but doesn't.
        function showHash(row, stored, other, words) {
            const line = row.querySelector(".log-hash");
            const chip = (text, wrong) => {
                const code = document.createElement("code");
                code.className = wrong ? "hash is-wrong" : "hash";
                code.textContent = text.slice(0, 8);
                return code;
            };
            const say = document.createElement("span");
            say.textContent = words;
            if (other) {
                const unequal = document.createElement("b");
                unequal.textContent = "≠";
                line.replaceChildren(chip(stored), unequal, chip(other, true), say);
            } else {
                line.replaceChildren(chip(stored), say);
            }
            row.classList.toggle("is-broken", Boolean(other));
        }

        async function render() {
            const run = ++latest;
            const found = await verify(entries);
            const now = await Promise.all(entries.map((entry) => hashOf(entry.prev, entry)));
            if (run !== latest) return; // someone typed on while this was worked out

            entries.forEach((entry, i) => {
                const below = entries[i + 1];
                if (now[i] !== entry.hash) {
                    showHash(rows[i], entry.hash, now[i], "what the line gives now");
                } else if (below && below.prev !== entry.hash) {
                    showHash(rows[i], entry.hash, below.prev, `still in line ${i + 2}`);
                } else {
                    showHash(rows[i], entry.hash, null, below ? `repeated in line ${i + 2}` : "waits for line 5");
                }
            });

            const touched = JSON.stringify(entries) !== written;
            const last = entries.length;
            result.classList.toggle("is-wrong", Boolean(found));
            restart.hidden = !found;

            if (!found && !touched) {
                step = "edit";
                setText(result, `The log is intact: ${last} entries, none changed or removed.`);
                setText(note, "The command reads the file from the top and works out every hash again. Here they all match.");
                setText(next, "Change the price in line 3");
            } else if (!found) {
                step = "restore";
                setText(result, `The log is intact: ${last} entries, none changed or removed.`);
                setText(note, "The edit passes now, because the hashes were made again to match. Only an older copy, kept somewhere else, would show it.");
                setText(next, "Put the old log back");
            } else if (found.kind === "changed") {
                step = () => rehashOne(found.line - 1);
                setText(result, `The log was changed by hand: ${found.problem}`);
                setText(note, "The words are new, but the hash beside them is still the old one.");
                setText(next, `Give line ${found.line} a new hash`);
            } else {
                step = () => rehash(entries, found.line - 1);
                setText(result, `The log was changed by hand: ${found.problem}`);
                setText(note, `Line ${found.line - 1} adds up again, but line ${found.line} still holds its old hash.`);
                setText(next, found.line === last ? `Redo line ${last} as well` : `Redo lines ${found.line} to ${last} as well`);
            }
        }

        async function rehashOne(index) {
            entries[index].hash = await hashOf(entries[index].prev, entries[index]);
        }

        function restore() {
            entries = JSON.parse(written);
            fields.forEach((field, i) => {
                field.value = entries[i].text;
            });
        }

        next.addEventListener("click", async () => {
            if (step === "edit") {
                entries[2].text = "Ordered #3 for ₹29,490";
                fields[2].value = entries[2].text;
            } else if (step === "restore") {
                restore();
            } else {
                await step();
            }
            render();
        });

        restart.addEventListener("click", (event) => {
            restore();
            render();
            next.focus({ preventScroll: event.detail > 0 });
        });

        fields.forEach((field, i) => {
            field.readOnly = false;
            // Safari puts a field behind the sticky header when tabbing backwards.
            field.addEventListener("focus", () => {
                requestAnimationFrame(() => field.scrollIntoView({ block: "nearest" }));
            });
            field.addEventListener("input", () => {
                entries[i].text = field.value;
                render();
            });
        });

        restore(); // the fields start with the same words as the entries
        render();
    }

    /* ---------- A device without a login ---------- */

    // Some of the words in Pigeon's server/names.js.
    const ADJECTIVES = ["Amber", "Brave", "Bright", "Clever", "Cosmic", "Gentle", "Golden", "Jolly", "Lucky", "Mellow", "Misty", "Nimble", "Quiet", "Silver", "Sunny", "Swift"];
    const ANIMALS = ["Badger", "Bear", "Crane", "Dolphin", "Falcon", "Finch", "Heron", "Koala", "Lemur", "Lynx", "Moose", "Owl", "Panda", "Puffin", "Robin", "Seal"];

    function setUpDevices(demo) {
        const list = demo.querySelector(".devices");
        const token = demo.querySelector('[data-out="token"]');
        const visitor = demo.querySelector('[data-out="visitor"]');

        const pick = (words) => words[Math.floor(Math.random() * words.length)];

        function newName() {
            const taken = Array.from(list.querySelectorAll("span"), (el) => el.textContent);
            let name;
            do name = `${pick(ADJECTIVES)} ${pick(ANIMALS)}`;
            while (taken.includes(name));
            return name;
        }

        demo.querySelector("[data-visit]").addEventListener("click", async () => {
            // 32 random bytes, written out as 64 characters.
            const bytes = crypto.getRandomValues(new Uint8Array(32));
            const secret = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
            const hash = await sha256(secret);

            const row = list.lastElementChild.cloneNode(true);
            const name = newName();
            row.querySelector("span").textContent = name;
            row.querySelector("code").textContent = hash.slice(0, 8);
            list.lastElementChild.classList.remove("is-here");
            // The list keeps its height: the top row makes room for the new one.
            list.firstElementChild.remove();
            list.append(row);

            token.textContent = secret.slice(0, 20) + "…";
            visitor.textContent = `The new device is called ${name}. The server keeps the hash ${hash.slice(0, 8)}, not the token.`;
        });
    }

    showAll("[data-needs-js]");
    setUpFlow(document.getElementById("flow"));

    // Browsers only offer SHA-256 on https pages and on localhost.
    if (window.crypto && crypto.subtle) {
        showAll("[data-needs-hash]");
        setUpLog(document.getElementById("log-demo"));
        setUpDevices(document.getElementById("device-demo"));
    } else {
        showAll("[data-no-hash]");
    }
})();
