// The small working parts on the home page: the Giggaboo wall, Kharcha's
// "left to spend" card and Pigeon's request steps.
// Without this file the page still reads fine: the buttons stay hidden.
(function () {
    const root = document.documentElement;
    root.classList.add("js");

    // Kharcha's meter, Pigeon's steps, Session Healer's example and "Lately" play once, when
    // a quarter of the tile is on screen (see .in-view in index.css).
    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("in-view");
            observer.unobserve(entry.target);
        });
    }, { threshold: 0.25 });
    document.querySelectorAll(".lead-tile, .tile-late, .tile-bot").forEach((tile) => observer.observe(tile));

    // ---------- Giggaboo: a light runs over the wall and stops on a game ----------
    const wall = document.querySelector(".wall");
    const pick = document.querySelector("[data-pick]");

    if (wall && pick) {
        const games = [...wall.querySelectorAll("li:not(.add)")];
        const status = document.querySelector("[data-pick-status]");
        const lessMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const HOPS = 9;
        let chosen = null;
        let running = false;
        let landedAt = -1000;

        const randomFrom = (list) => list[Math.floor(Math.random() * list.length)];

        function light(game) {
            games.forEach((other) => other.classList.toggle("lit", other === game));
        }

        // On small screens the wall scrolls sideways: only light games you can see.
        function onScreen() {
            const box = wall.getBoundingClientRect();
            return games.filter((game) => {
                const spot = game.getBoundingClientRect();
                return spot.left >= box.left && spot.right <= box.right;
            });
        }

        function land() {
            chosen = randomFrom(games);
            light(chosen);
            wall.scrollTo({
                left: chosen.offsetLeft - wall.offsetLeft - (wall.clientWidth - chosen.offsetWidth) / 2,
                behavior: lessMotion.matches ? "auto" : "smooth",
            });
            // The first piece of text only: the newest games have a "new" tag after it.
            const name = chosen.querySelector("a span").firstChild.textContent.trim();
            pick.textContent = `Play ${name}`;
            status.textContent = `Neon ${name} it is. Press again to play.`;
            running = false;
            landedAt = performance.now();
        }

        function hop(count, list) {
            if (count === HOPS) {
                land();
                return;
            }
            light(randomFrom(list));
            setTimeout(() => hop(count + 1, list), 64 + count * 14);
        }

        pick.addEventListener("click", () => {
            // A click just after the light stops was meant for the light, not for "Play".
            if (running || performance.now() - landedAt < 600) return;
            // Second press: open the game (browsers block tabs we open by ourselves).
            if (chosen) {
                chosen.querySelector("a").click();
                chosen = null;
                pick.textContent = "Pick another";
                status.textContent = "";
                return;
            }
            running = true;
            hop(lessMotion.matches ? HOPS : 0, onScreen());
        });
    }

    // ---------- Kharcha: tap a spend and see what is left for today ----------
    // Same sums as the app's own sample screen: 1361 for the day, 960 spent.
    const DAY = 1361;
    const SPENT = 960;
    const spends = document.querySelector("[data-spend]");

    if (spends) {
        const left = document.querySelector("[data-left]");
        const meter = document.querySelector("[data-meter]");

        spends.addEventListener("click", (event) => {
            const button = event.target.closest("button");
            if (!button) return;
            const pressed = button.getAttribute("aria-pressed") === "true";
            button.setAttribute("aria-pressed", String(!pressed));

            let spent = SPENT;
            spends.querySelectorAll('[aria-pressed="true"]').forEach((on) => {
                spent += Number(on.dataset.amount);
            });
            left.textContent = `₹${DAY - spent}`;
            meter.style.setProperty("--spent", spent / DAY);
        });
    }

    // ---------- Pigeon: move a request from shipped to received ----------
    const next = document.querySelector("[data-next]");

    if (next) {
        const steps = [...document.querySelectorAll("[data-rail] li")];
        const step = document.querySelector("[data-step]");
        const SHIPPED = 3;
        const labels = { 3: "Mark as arrived", 4: "I received it", 5: "Start again" };
        const notes = { 3: "Shipped, on its way", 4: "Arrived, the requester confirms", 5: "Received, request closed" };
        let at = SHIPPED;

        next.addEventListener("click", () => {
            at = at === steps.length - 1 ? SHIPPED : at + 1;
            steps.forEach((item, i) => {
                item.classList.toggle("done", i <= at);
                if (i === at) item.setAttribute("aria-current", "step");
                else item.removeAttribute("aria-current");
            });
            next.textContent = labels[at];
            step.textContent = notes[at];
        });
    }

    // ---------- Session Healer: break a session and watch it come back ----------
    const trouble = document.querySelector("[data-trouble]");

    if (trouble) {
        const buttons = [...trouble.querySelectorAll("button")];
        const cases = [...document.querySelectorAll(".sh-stage ol")];
        const healed = document.querySelector("[data-healed]");

        trouble.addEventListener("click", (event) => {
            const at = buttons.indexOf(event.target.closest("button"));
            if (at < 0) return;
            buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === at)));
            cases.forEach((list) => list.classList.remove("on"));
            void cases[at].offsetWidth;  // lets the same example play again
            cases[at].classList.add("on");
            healed.textContent = [...cases[at].children].map((line) => line.textContent.replace(/\.?$/, ".")).join(" ");
        });
    }
})();
