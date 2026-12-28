// Dark mode toggle.
// With no saved choice the site follows the system setting (handled in CSS).
// Clicking the toggle saves "light" or "dark" and overrides the system.
(function () {
    const root = document.documentElement;
    const toggle = document.getElementById("theme-toggle");
    if (!toggle) return;

    const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

    function currentTheme() {
        return root.dataset.theme || (systemDark.matches ? "dark" : "light");
    }

    function updateButton() {
        const dark = currentTheme() === "dark";
        toggle.setAttribute("aria-pressed", String(dark));
        toggle.title = dark ? "Switch to light mode" : "Switch to dark mode";
        // The browser's own bar on phones follows the page.
        document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
            meta.content = dark ? "#09090b" : "#f5f5f3";
        });
    }

    // Changes every colour at once, without the buttons' fade (.theme-switch in index.css).
    function show(theme) {
        root.classList.add("theme-switch");
        root.dataset.theme = theme;
        void root.offsetWidth;  // the new colours are worked out here, before the class goes
        requestAnimationFrame(() => root.classList.remove("theme-switch"));
    }

    toggle.addEventListener("click", () => {
        const next = currentTheme() === "dark" ? "light" : "dark";
        show(next);
        try {
            localStorage.setItem("theme", next);
        } catch (e) {
            // Storage blocked: the choice lasts until the page is closed.
        }
        updateButton();
    });

    // The theme can change while this page is out of sight: in another tab, or
    // on a page you came back from.
    function reread() {
        try {
            const saved = localStorage.getItem("theme");
            if (saved === "light" || saved === "dark") show(saved);
        } catch (e) {
            return;
        }
        updateButton();
    }

    window.addEventListener("pageshow", (event) => {
        if (event.persisted) reread();
    });
    window.addEventListener("storage", (event) => {
        if (event.key === "theme") reread();
    });

    // Keep the button label right if the system setting changes.
    systemDark.addEventListener("change", updateButton);
    updateButton();
})();
