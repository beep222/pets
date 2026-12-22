"use strict";

const list = document.getElementById("pets");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// On GitHub Pages, the address says which project the page belongs to
const owner = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
const project = location.pathname.split("/")[1] || `${owner}.github.io`;

// Asks GitHub which pets were uploaded. It answers only 60 times an hour for
// each internet connection, so an answer is used again for a few minutes, and
// when GitHub refuses, the last answer and the list in pets.js fill in.
const KEEP_MINUTES = 3;
async function findPets() {
  if (!owner) return PETS;
  const key = `pet list of ${owner}/${project}`;
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(key));
  } catch {}
  const age = Date.now() - saved?.time;
  if (age >= 0 && age < KEEP_MINUTES * 60000) return saved.paths;
  try {
    const answer = await fetch(`https://api.github.com/repos/${owner}/${project}/git/trees/HEAD?recursive=1`, { signal: AbortSignal.timeout(6000) });
    if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
    const { tree } = await answer.json();
    const paths = tree.map((file) => file.path).filter((path) => /\.pgbud$/i.test(path));
    try {
      localStorage.setItem(key, JSON.stringify({ time: Date.now(), paths }));
    } catch {} // storage is blocked
    return paths;
  } catch (error) {
    console.warn("Using the saved list of pets:", error.message);
    return [...new Set([...(saved?.paths ?? []), ...PETS])];
  }
}

// Turns a path such as "pets/AI Pet.pgbud" into a working address
const address = (path) => path.split("/").map(encodeURIComponent).join("/");

// The folder picks the tab: pets/ai, pets/devs or pets/community. Pets lying
// anywhere else only show up under "All".
const FOLDERS = ["ai", "devs", "community"];
const nameOf = (path) => path.split("/").pop();
function tabOf(path) {
  const folder = path.split("/").slice(0, -1).pop()?.toLowerCase();
  return FOLDERS.includes(folder) ? folder : "";
}

// A pet that was sorted into a folder hides its old copy outside the folders.
function withoutOldCopies(paths) {
  const sorted = new Set(paths.filter(tabOf).map(nameOf));
  return paths.filter((path) => tabOf(path) || !sorted.has(nameOf(path)));
}

async function readPet(path) {
  const answer = await fetch(address(path));
  if (!answer.ok) throw new Error("missing file");
  const file = await answer.json();
  const { format, pet, mind } = file;
  if (format !== "page-buddy-pet" || !pet.images.stand) throw new Error("not a pet file");
  for (const picture of Object.values(pet.images)) {
    if (!/^data:image\/(png|gif|webp|jpeg);base64,/.test(picture.src)) throw new Error("odd picture");
  }
  // The file name is the pet's name, also inside the file people download
  pet.label = path.split("/").pop().replace(/\.pgbud$/i, "");
  const extra = mind?.messages?.length ? "This file includes saved chats." : mind?.prompt ? "Comes with its own personality for the AI chat." : "";
  return { file, pet, extra };
}

function makeCard(path, { file, pet, extra }) {
  const card = document.createElement("li");
  card.dataset.tab = tabOf(path);
  card.dataset.name = pet.label.toLowerCase();
  const { images } = pet;
  // Whole-number zoom keeps the pixels even
  const zoom = Math.max(1, Math.min(6, Math.floor(170 / Math.max(images.stand.w, images.stand.h))));

  const stage = document.createElement("button");
  stage.type = "button";
  stage.className = "stage";
  stage.setAttribute("aria-label", `Make ${pet.label} happy`);
  const picture = document.createElement("img");
  picture.alt = "";
  stage.append(picture);
  const show = (pose) => {
    const image = images[pose] ?? images.stand;
    if (picture.src === image.src) return;
    picture.src = image.src;
    picture.style.width = image.w * zoom + "px";
    picture.style.maxHeight = "200px";
  };
  show("stand");

  let happyUntil = 0;
  let step = 0;
  const steps = images.walk ? ["stand", "walk", "stand", images.walk2 ? "walk2" : "walk"] : ["stand"];
  stage.addEventListener("click", () => {
    happyUntil = Date.now() + 1500;
    show("happy");
    setTimeout(() => Date.now() >= happyUntil && show("stand"), 1550);
  });
  setInterval(() => {
    if (calm.matches || Date.now() < happyUntil) return;
    // Walk on the spot for a while, then rest
    step = (step + 1) % 24;
    show(step < 12 ? steps[step % steps.length] : "stand");
  }, 220);

  const name = document.createElement("p");
  name.className = "name";
  name.textContent = pet.label;
  const get = document.createElement("a");
  get.className = "get";
  get.href = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: "application/octet-stream" }));
  get.download = path.split("/").pop();
  get.textContent = "Download";
  get.setAttribute("aria-label", `Download ${pet.label}`);

  card.append(stage, name);
  if (extra) {
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = extra;
    card.append(note);
  }
  card.append(get);
  return card;
}

// ---------- Tabs and search ----------

const tabs = document.getElementById("tabs");
const search = document.getElementById("search");
const empty = document.getElementById("empty");
let tab = "all";

function filter() {
  const words = search.value.trim().toLowerCase();
  let shown = 0;
  for (const card of list.children) {
    card.hidden = (tab !== "all" && card.dataset.tab !== tab) || !card.dataset.name.includes(words);
    if (!card.hidden) shown++;
  }
  if (shown) empty.textContent = "";
  else if (words) empty.textContent = `No pets here called "${search.value.trim()}".`;
  else empty.textContent = tab === "community" ? "No community pets yet. Yours could be the first!" : "No pets here yet.";
}

tabs.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  tab = button.dataset.tab;
  for (const other of tabs.children) other.setAttribute("aria-pressed", other === button);
  filter();
});
search.addEventListener("input", filter);

async function start() {
  const paths = withoutOldCopies(await findPets());
  const results = await Promise.allSettled(paths.map(readPet));
  const broken = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") list.append(makeCard(paths[i], result.value));
    else broken.push(paths[i].split("/").pop());
  });
  if (broken.length) {
    const problem = document.getElementById("problem");
    problem.textContent = location.protocol === "file:"
      ? "The pets only show up once this page is online."
      : `Couldn't load ${broken.join(", ")}. New pets can take a few minutes to show up.`;
    problem.hidden = false;
  }
  filter();
}

if (owner) {
  const contact = document.getElementById("contact");
  contact.querySelector("a").href = `https://github.com/${owner}/${project}/issues`;
  contact.hidden = false;
}

start();
