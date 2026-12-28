// Comments on blog posts, powered by Cusdis (cusdis.com).
//
// Visitors leave a comment with just a name (email optional). New comments
// wait for your approval in the Cusdis dashboard before they appear.
//
// SETUP: paste your Cusdis App ID below
// (cusdis.com -> your website -> Embed Code -> the value of data-app-id).
// Until it is set, the comment section stays hidden so the live site never
// shows a broken box.
const CUSDIS_APP_ID = "";

(function () {
    const section = document.querySelector("[data-comments]");
    const thread = document.getElementById("cusdis_thread");
    if (!CUSDIS_APP_ID || !section || !thread) return;

    const root = document.documentElement;
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

    // Same rule as theme.js: a saved choice wins, otherwise follow the system.
    function currentTheme() {
        return root.dataset.theme || (systemDark.matches ? "dark" : "light");
    }

    function syncTheme() {
        if (window.CUSDIS && window.CUSDIS.setTheme) window.CUSDIS.setTheme(currentTheme());
    }

    thread.dataset.host = "https://cusdis.com";
    thread.dataset.appId = CUSDIS_APP_ID;
    thread.dataset.theme = currentTheme();
    section.hidden = false;

    const script = document.createElement("script");
    script.src = "https://cusdis.com/js/cusdis.es.js";
    script.async = true;
    // Blocked or down: no heading without a comment box under it.
    script.addEventListener("error", () => {
        section.hidden = true;
    });
    document.body.appendChild(script);

    // Keep the comment box in step with the site's dark mode toggle.
    new MutationObserver(syncTheme).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    systemDark.addEventListener("change", syncTheme);
})();
