import * as seal from "./seal.js";

const $ = (id) => document.getElementById(id);

const run = async (fn) => {
  $("error").textContent = "";
  $("result").value = "";
  try {
    $("result").value = await fn($("text").value, $("key").value);
    return true;
  } catch (e) {
    $("error").textContent = e.message;
  }
};

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const fromNow = (date) => {
  const min = Math.round((date - Date.now()) / 60_000);
  if (Math.abs(min) < 60) return rtf.format(min, "minute");
  if (Math.abs(min) < 48 * 60) return rtf.format(Math.round(min / 60), "hour");
  return rtf.format(Math.round(min / 1440), "day");
};

// The ledger lists previews only; the full token of one entry is fetched when it is opened.
let entries = [];
const loadBoard = async () => {
  const res = await fetch("/api/messages");
  if (!res.ok) throw new Error(res.status);
  entries = await res.json();
  renderBoard();
};

const openEntry = async (id) => {
  $("error").textContent = "";
  $("result").value = "";
  const res = await fetch(`/api/messages/${id}`);
  if (!res.ok) { $("error").textContent = (await res.json().catch(() => ({}))).error ?? "That missive has faded."; return; }
  $("text").value = (await res.json()).token;
  $("bureau").scrollIntoView({ behavior: "smooth" });
  $("key").focus({ preventScroll: true });
};

const renderBoard = () => {
  $("board-empty").hidden = entries.length > 0;
  $("board").replaceChildren(...entries.map((m) => {
    const li = $("board-item").content.firstElementChild.cloneNode(true);
    li.id = `entry-${m.id}`;
    li.querySelector(".no").textContent = `No. ${String(m.id).padStart(4, "0")}`;
    const expires = new Date(m.expires_at + "Z"), time = li.querySelector("time");
    time.dateTime = expires.toISOString();
    time.title = `Lodged ${new Date(m.created_at + "Z").toLocaleString()} · fades ${expires.toLocaleString()}`;
    time.textContent = `fades ${fromNow(expires)}`;
    li.querySelector("code").textContent = m.preview + "…"; // textContent: never innerHTML for user data
    li.querySelector(".open").onclick = () => openEntry(m.id);
    const link = li.querySelector(".link");
    link.onclick = () => copy(link, `${location.origin}/#${li.id}`);
    return li;
  }));
  showLinkedEntry();
};

// A ledger link (#entry-42) lands on the board with that row highlighted. No key, ever.
// (not CSS :target: the row is rendered after load, and browsers resolve :target only on navigation)
const showLinkedEntry = () => {
  document.querySelectorAll(".linked").forEach((el) => el.classList.remove("linked"));
  const id = location.hash.slice(1);
  if (!id.startsWith("entry-")) return ($("entry-missing").hidden = true);
  const row = document.getElementById(id);
  row?.classList.add("linked");
  $("entry-missing").hidden = !!row;
  (row ?? $("board-title")).scrollIntoView({ block: row ? "center" : "start" });
};

const publish = async (token) => {
  const res = await fetch("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, ttl: $("ttl").value }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `The ledger refused it (${res.status}).`);
  // show it at once: the ledger listing may be cached by nginx for up to a second
  entries = [await res.json(), ...entries];
  renderBoard();
};

$("pin").onchange = () => { $("ttl").disabled = !$("pin").checked; };
$("btn-generate").onclick = () => { $("key").value = seal.generateKey(); };
$("btn-encrypt").onclick = async () => {
  if (!(await run(seal.encrypt)) || !$("pin").checked) return;
  try { await publish($("result").value); } catch (e) { $("error").textContent = e.message; }
};
$("btn-decrypt").onclick = () => run(seal.decrypt);
const copy = async (btn, text) => {
  if (!text) return;
  await navigator.clipboard.writeText(text);
  const label = (btn.dataset.label ??= btn.textContent);
  btn.textContent = "Copied ✓";
  setTimeout(() => (btn.textContent = label), 1500);
};
$("btn-copy").onclick = () => copy($("btn-copy"), $("result").value);

window.addEventListener("hashchange", showLinkedEntry);

loadBoard().catch(() => { $("board-empty").textContent = "The board could not be fetched."; });
