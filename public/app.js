import { fernet } from "./fernet.js";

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

const loadBoard = async () => {
  const list = await (await fetch("/api/messages")).json();
  $("board-empty").hidden = list.length > 0;
  $("board").replaceChildren(...list.map((m) => {
    const li = $("board-item").content.firstElementChild.cloneNode(true);
    li.querySelector("time").textContent = new Date(m.created_at + "Z").toLocaleString();
    li.querySelector("code").textContent = m.token; // textContent: never innerHTML for user data
    li.querySelector("button").onclick = () => {
      $("text").value = m.token;
      $("result").value = "";
      $("bureau").scrollIntoView({ behavior: "smooth" });
      $("key").focus({ preventScroll: true });
    };
    return li;
  }));
};

const publish = async (token) => {
  const res = await fetch("/api/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!res.ok) throw new Error((await res.json()).error);
  await loadBoard();
};

$("btn-generate").onclick = () => { $("key").value = fernet.generateKey(); };
$("btn-encrypt").onclick = async () => {
  if (!(await run(fernet.encrypt)) || !$("pin").checked) return;
  try { await publish($("result").value); } catch (e) { $("error").textContent = e.message; }
};
$("btn-decrypt").onclick = () => run(fernet.decrypt);
$("btn-copy").onclick = async () => {
  if (!$("result").value) return;
  await navigator.clipboard.writeText($("result").value);
  $("btn-copy").textContent = "Copied ✓";
  setTimeout(() => ($("btn-copy").textContent = "Copy"), 1500);
};

loadBoard().catch(() => { $("board-empty").textContent = "The board could not be fetched."; });
