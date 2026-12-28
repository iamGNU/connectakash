// Resume download form.
//
// Clicking "Download resume" opens a short form (name, email and a few
// optional details). On submit the details are sent to a Google Form, which
// adds a row to its Google Sheet, and the resume download starts.
//
// SETUP: paste your Google Form's ID and the entry IDs of its questions below.
// Until GOOGLE_FORM_ID is set, the button downloads the resume directly, so the
// live site never shows a broken form.
const RESUME_FORM = {
    GOOGLE_FORM_ID: "1FAIpQLSe4dB2I4maEavkbeuqV5eDsG_qTYSfVm7nshavC_1hDrzfdkQ", // the long ID from https://docs.google.com/forms/d/e/<ID>/viewform
    ENTRY: {
        name: "entry.1750657200",
        email: "entry.454063224",
        company: "entry.1202586964",
        role: "entry.836007048",
        message: "entry.1946602303",
    },
};

const RESUME_URL = "/resources/assetResume.pdf";
const RESUME_FILENAME = "AkashAnand_Resume.pdf";
const REMEMBER_KEY = "resume-requested";
const LONGEST_WAIT = 4000; // milliseconds the download waits for Google Forms

(function () {
    const triggers = document.querySelectorAll("[data-resume]");
    const dialog = document.getElementById("resume-dialog");
    // Browsers too old for <dialog> just download the file.
    if (!triggers.length || !dialog || !dialog.showModal) return;

    const form = dialog.querySelector("form");
    const status = dialog.querySelector("[data-resume-status]");
    const submit = form.querySelector('button[type="submit"]');
    const formView = dialog.querySelector("[data-resume-form]");
    const doneView = dialog.querySelector("[data-resume-done]");
    const configured = Boolean(RESUME_FORM.GOOGLE_FORM_ID && RESUME_FORM.ENTRY.name && RESUME_FORM.ENTRY.email);
    let openedAt = 0;

    function startDownload() {
        const link = document.createElement("a");
        link.href = RESUME_URL;
        link.download = RESUME_FILENAME;
        document.body.appendChild(link);
        link.click();
        link.remove();
        // Count downloads in GoatCounter too, if it has loaded.
        try {
            if (window.goatcounter && window.goatcounter.count) {
                window.goatcounter.count({ path: "resume-download", title: "Resume download", event: true });
            }
        } catch (e) {
            // Analytics blocked: the download still works.
        }
    }

    function remembered() {
        try {
            return localStorage.getItem(REMEMBER_KEY) === "1";
        } catch (e) {
            return false;
        }
    }

    function remember() {
        try {
            localStorage.setItem(REMEMBER_KEY, "1");
        } catch (e) {
            // Storage blocked: they'll see the form again next time.
        }
    }

    function showView(done) {
        formView.hidden = done;
        doneView.hidden = !done;
    }

    triggers.forEach((trigger) => {
        trigger.addEventListener("click", (event) => {
            // Not set up yet, or this visitor already filled in the form:
            // let the link download the file as normal.
            if (!configured || remembered()) {
                if (trigger.tagName !== "A") startDownload();
                return;
            }
            event.preventDefault();
            showView(false);
            status.textContent = "";
            dialog.showModal();
            openedAt = performance.now();
            // On touch screens this would bring up the keyboard over the form.
            if (matchMedia("(hover: hover)").matches) form.querySelector("input").focus();
        });
    });

    // Close with the X button or by clicking the dark backdrop. The press must
    // start there too: selecting text and letting go outside is not a click.
    // The second press of a double click on "Download resume" doesn't count.
    function onBackdrop(event) {
        const box = dialog.getBoundingClientRect();
        return event.target === dialog &&
            (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
    }

    let pressedBackdrop = false;
    dialog.addEventListener("pointerdown", (event) => {
        pressedBackdrop = onBackdrop(event) && performance.now() - openedAt > 500;
    });

    dialog.addEventListener("click", (event) => {
        if ((pressedBackdrop && onBackdrop(event)) || event.target.closest("[data-close]")) dialog.close();
    });

    dialog.querySelector("[data-download-again]").addEventListener("click", startDownload);

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;

        const data = new FormData(form);
        const body = new URLSearchParams();
        for (const [field, entry] of Object.entries(RESUME_FORM.ENTRY)) {
            const value = (data.get(field) || "").toString().trim();
            if (entry && value) body.append(entry, value);
        }

        submit.disabled = true;
        status.textContent = "Sending…";

        try {
            // Google Forms doesn't allow reading the reply from another site
            // ("no-cors"), so a network error is the only failure we can see.
            const sent = fetch(`https://docs.google.com/forms/d/e/${RESUME_FORM.GOOGLE_FORM_ID}/formResponse`, {
                method: "POST",
                mode: "no-cors",
                body,
            });
            // On a slow connection the resume comes first; the details still go out after it.
            await Promise.race([sent, new Promise((done) => setTimeout(done, LONGEST_WAIT))]);
        } catch (e) {
            // Offline or blocked: still give them the resume.
        }

        remember();
        startDownload();
        const name = (data.get("name") || "").toString().trim().split(/\s+/)[0];
        dialog.querySelector("[data-resume-name]").textContent = name ? `, ${name}` : "";
        showView(true);
        dialog.querySelector("[data-resume-thanks]").focus();
        status.textContent = "";
        submit.disabled = false;
        form.reset();
    });
})();
