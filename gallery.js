"use strict";

const list = document.getElementById("pets");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// On GitHub Pages, the address says which project the page belongs to
const owner = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
const project = location.pathname.split("/")[1] || `${owner}.github.io`;

// Asks GitHub which pets were uploaded. It answers 60 times an hour for each
// internet connection, so the last answer is kept for when it refuses.
async function findPets() {
  if (!owner) return PETS;
  const saved = `pets of ${owner}/${project}`;
  try {
    const answer = await fetch(`https://api.github.com/repos/${owner}/${project}/git/trees/HEAD?recursive=1`, { signal: AbortSignal.timeout(6000) });
    if (!answer.ok) throw new Error(`GitHub answered ${answer.status}`);
    const { tree } = await answer.json();
    const paths = tree.map((file) => file.path).filter((path) => /\.pgbud$/i.test(path));
    localStorage.setItem(saved, JSON.stringify(paths));
    return paths;
  } catch (error) {
    console.warn("Using the saved list of pets:", error.message);
    try {
      return JSON.parse(localStorage.getItem(saved)) ?? PETS;
    } catch {
      return PETS;
    }
  }
}

// Turns a path such as "pets/AI Pet.pgbud" into a working address
const address = (path) => path.split("/").map(encodeURIComponent).join("/");

async function readPet(path) {
  const answer = await fetch(address(path));
  if (!answer.ok) throw new Error("missing file");
  const { format, pet, mind } = await answer.json();
  if (format !== "page-buddy-pet" || !pet.images.stand) throw new Error("not a pet file");
  for (const picture of Object.values(pet.images)) {
    if (!/^data:image\/(png|gif|webp|jpeg);base64,/.test(picture.src)) throw new Error("odd picture");
  }
  const extra = mind?.messages?.length ? "This file includes saved chats." : mind?.prompt ? "Comes with its own personality for the AI chat." : "";
  return { pet, extra };
}

function makeCard(path, { pet, extra }) {
  const card = document.createElement("li");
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
  get.href = address(path);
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

async function start() {
  const paths = await findPets();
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
}

if (owner) {
  const contact = document.getElementById("contact");
  contact.querySelector("a").href = `https://github.com/${owner}/${project}/issues`;
  contact.hidden = false;
}

start();
