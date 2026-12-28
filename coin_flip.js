// Coin Flip: toss a coin and keep count until the page is closed.
const coinButton = document.getElementById("coin-button");
const coin = document.getElementById("coin");
const result = document.getElementById("result");
const headsCount = document.getElementById("heads-count");
const tailsCount = document.getElementById("tails-count");
const headsShare = document.getElementById("heads-share");
const historyLabel = document.getElementById("history-label");
const historyList = document.getElementById("history");
const resetButton = document.getElementById("reset");

const HISTORY_LENGTH = 10; // as many as the rings on the page
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

let heads = 0;
let tails = 0;
let turned = 0;        // how far the coin has been turned so far, in degrees
let showing = "Heads"; // the side that faces up
let flipping = false;

function historyText(total) {
    if (total === 0) return "Even odds. Tosses show up here.";
    if (total === 1) return "1 toss";
    if (total <= HISTORY_LENGTH) return `${total} tosses, newest first`;
    return `Last ${HISTORY_LENGTH} of ${total} tosses, newest first`;
}

function updateStats() {
    const total = heads + tails;
    headsCount.textContent = heads;
    tailsCount.textContent = tails;
    headsShare.style.width = total ? `${(heads / total) * 100}%` : "";
    historyLabel.textContent = historyText(total);
    // The CSS hides this before the first toss. Older Safari needs telling when to show it.
    resetButton.style.visibility = total ? "visible" : "hidden";
}

function addToHistory(side) {
    const item = document.createElement("li");
    item.textContent = side[0];
    item.setAttribute("aria-label", side);
    item.classList.toggle("is-heads", side === "Heads");
    historyList.prepend(item);
    if (historyList.children.length > HISTORY_LENGTH) historyList.lastElementChild.remove();
}

function tossCoin() {
    if (flipping) return;
    flipping = true;

    const toss = Math.random() < 0.5 ? "Heads" : "Tails";
    // Five full turns, plus half a turn when the other side has to end up on top.
    turned += 1800 + (toss === showing ? 0 : 180);
    showing = toss;
    coin.dataset.side = toss; // for printing
    coin.style.transform = `rotateX(${turned}deg)`;
    coinButton.classList.add("tossing");
    result.textContent = "In the air...";

    // With reduced motion the coin doesn't spin, so there is nothing to wait for.
    setTimeout(() => {
        if (toss === "Heads") {
            heads++;
        } else {
            tails++;
        }
        result.textContent = toss;
        addToHistory(toss);
        updateStats();
        coinButton.classList.remove("tossing");
        flipping = false;
    }, reducedMotion.matches ? 0 : 1000);
}

function resetGame() {
    if (flipping) return;
    heads = 0;
    tails = 0;
    historyList.replaceChildren();
    updateStats();
    result.textContent = "Heads or tails?";
    coinButton.focus(); // the button that was just pressed is hidden now
}

coinButton.addEventListener("click", tossCoin);
resetButton.addEventListener("click", resetGame);
