// Demos on the Kharcha page: the "safe to spend" sums, the bank message
// and the change that is sent twice. Without JavaScript the page shows the
// finished examples, and the buttons stay hidden.
(function () {
    // The app writes amounts the Indian way: 1,45,524.
    const grouped = new Intl.NumberFormat("en-IN");

    function rupees(amount) {
        return (amount < 0 ? "−₹" : "₹") + grouped.format(Math.abs(amount));
    }

    // Nearest whole rupee, halves up, like the app.
    function wholeRupees(amount) {
        return Math.floor(amount + 0.5);
    }

    document.querySelectorAll("[data-needs-js]").forEach((el) => {
        el.hidden = false;
    });

    /* ---------- Safe to spend ---------- */

    // The month part of plan() in Kharcha's fin_plan.py, without EMIs and old
    // debts. Change it only together with that file.
    function safeToSpend(month) {
        const target = wholeRupees(month.income * month.rate / 100);
        // Someone who has already moved more than the target keeps the larger sum.
        const kept = Math.max(target, month.moved);
        const toMove = Math.max(0, target - month.moved);
        // Until income arrives, what you expect counts as there.
        const coming = month.later ? month.income : 0;

        const byPlan = month.income - kept - month.spent - month.bills;
        const really = month.cash + coming - month.card - month.bills - toMove;
        const safe = Math.min(byPlan, really);
        const perDay = safe > 0 ? wholeRupees(safe / month.days) : 0;
        return { kept, toMove, coming, byPlan, really, safe, perDay };
    }

    const PRESETS = {
        // The worked example: 50,000 came in, 20 December.
        example: { income: 50000, rate: 20, spent: 23000, bills: 800, cash: 44000, later: false, card: 0, moved: 4000, days: 12 },
        // The plan says there is money, the bank says there isn't.
        low: { income: 50000, rate: 20, spent: 23000, bills: 800, cash: 14000, later: false, card: 2500, moved: 4000, days: 12 },
        before: { income: 50000, rate: 20, spent: 1400, bills: 800, cash: 6000, later: true, card: 0, moved: 0, days: 30 },
    };

    function setUpCalculator(calc) {
        const say = document.getElementById("calc-say");
        const later = document.getElementById("c-later");
        const presetButtons = calc.querySelectorAll("[data-preset]");
        const fields = {};
        const limits = { rate: [1, 90], days: [1, 31] };
        let sayTimer;

        ["income", "rate", "spent", "bills", "cash", "card", "moved", "days"].forEach((name) => {
            fields[name] = document.getElementById("c-" + name);
        });

        function read(name) {
            // Whole rupees only: 1200.50 is read as 1200.
            const typed = Number(fields[name].value.replace(/^\s*(₹|rs\.?|inr)\s*/i, "").replace(/\.\d*\s*$/, "").replace(/\D/g, ""));
            const [low, high] = limits[name] || [0, 99999999];
            return Math.min(high, Math.max(low, typed));
        }

        function show(name, text) {
            calc.querySelector(`[data-out="${name}"]`).textContent = text;
        }

        function update(announce) {
            const month = { later: later.checked };
            Object.keys(fields).forEach((name) => {
                month[name] = read(name);
            });
            const sum = safeToSpend(month);
            const planWins = sum.byPlan <= sum.really;
            const realWins = sum.really <= sum.byPlan;

            show("kept", grouped.format(sum.kept));
            show("bills", grouped.format(month.bills));
            show("toMove", grouped.format(sum.toMove));
            show("coming", grouped.format(sum.coming));
            show("byPlan", rupees(sum.byPlan));
            show("really", rupees(sum.really));
            show("perDay", rupees(sum.perDay));

            const days = month.days === 1 ? "1 day" : month.days + " days";
            let over = "nothing left this month";
            if (sum.safe > 0) over = `${rupees(sum.safe)} over ${days}`;
            if (sum.safe < 0) over = `${rupees(-sum.safe)} short this month`;
            show("over", over);

            let why = "Both sums agree.";
            if (!realWins) why = "The plan is the smaller sum, so it decides.";
            if (!planWins) why = "Less is really there than the plan expects, so that decides.";
            show("why", why);

            // Bars share one scale. A sum below zero has no bar.
            const longest = Math.max(sum.byPlan, sum.really, 1);
            [["plan", sum.byPlan, planWins], ["real", sum.really, realWins]].forEach(([name, amount, wins]) => {
                const bar = calc.querySelector(`[data-bar="${name}"]`);
                bar.style.setProperty("--w", Math.max(0, amount) / longest);
                bar.classList.toggle("is-smaller", wins);
                calc.querySelector(`[data-tag="${name}"]`).hidden = !wins;
            });

            // Tell screen readers once the typing stops, not on every key.
            clearTimeout(sayTimer);
            if (announce) {
                sayTimer = setTimeout(() => {
                    say.textContent = `Safe to spend today: ${rupees(sum.perDay)}, ${over}. ${why}`;
                }, 700);
            }
        }

        function write(name, value) {
            fields[name].value = grouped.format(value);
        }

        function markPreset(chosen) {
            presetButtons.forEach((button) => {
                button.setAttribute("aria-pressed", String(button.dataset.preset === chosen));
            });
        }

        Object.keys(fields).forEach((name) => {
            const field = fields[name];
            field.readOnly = false;
            field.addEventListener("input", () => {
                markPreset(null);
                update(true);
            });
            // Safari doesn't count the sticky answer box when it moves to a field.
            field.addEventListener("focus", () => {
                requestAnimationFrame(() => field.scrollIntoView({ block: "nearest" }));
            });
            // Tidy up on leaving the field: 45000 becomes 45,000.
            field.addEventListener("change", () => write(name, read(name)));
            // Arrow keys nudge the number, as they do in a number field.
            field.addEventListener("keydown", (event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                const step = limits[name] ? 1 : 500;
                write(name, Math.max(0, read(name) + (event.key === "ArrowUp" ? step : -step)));
                write(name, read(name));
                markPreset(null);
                update(true);
            });
        });

        later.disabled = false;
        later.addEventListener("change", () => {
            markPreset(null);
            update(true);
        });

        presetButtons.forEach((button) => {
            button.addEventListener("click", () => {
                const month = PRESETS[button.dataset.preset];
                Object.keys(fields).forEach((name) => write(name, month[name]));
                later.checked = month.later;
                markPreset(button.dataset.preset);
                update(true);
            });
        });

        // After a reload Firefox keeps the tick, but none of the numbers.
        later.checked = false;
        update(false);
    }

    /* ---------- Bank message ---------- */

    function setUpMessages(demo) {
        const buttons = demo.querySelectorAll("[data-show]");
        const say = document.getElementById("sms-say");
        buttons.forEach((button) => {
            button.addEventListener("click", () => {
                buttons.forEach((other) => {
                    other.setAttribute("aria-pressed", String(other === button));
                });
                demo.querySelectorAll("[data-message]").forEach((el) => {
                    el.classList.toggle("is-off", el.dataset.message !== button.dataset.show);
                });
                // Read out what became of the message: "Dropped" and why, or the draft.
                const result = demo.querySelector(".draft:not(.is-off)");
                say.textContent = Array.from(result.querySelectorAll("h4, p, dt, dd"), (el) => el.textContent).join(". ");
            });
        });
    }

    /* ---------- Sent twice, added once ---------- */

    function setUpSync(demo) {
        const sentCount = demo.querySelector('[data-out="sent"]');
        const lastTwo = Array.from(demo.querySelectorAll(".hop")).slice(-2);
        let sent = 2;

        demo.querySelector("button").addEventListener("click", () => {
            sent++;
            sentCount.textContent = sent;
            lastTwo.forEach((hop) => {
                hop.classList.remove("is-sending");
                void hop.offsetWidth; // restart the arrow
                hop.classList.add("is-sending");
            });
        });
    }

    setUpCalculator(document.getElementById("calc"));
    setUpMessages(document.getElementById("sms-demo"));
    setUpSync(document.getElementById("sync-demo"));
})();
