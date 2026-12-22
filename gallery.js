"use strict";

const list = document.getElementById("pets");
const calm = matchMedia("(prefers-reduced-motion: reduce)");

async function readPet(file) {
  const answer = await fetch("pets/" + encodeURIComponent(file));
  if (!answer.ok) throw new Error("missing file");
  const { format, pet, mind } = await answer.json();
  if (format !== "page-buddy-pet" || !pet.images.stand) throw new Error("not a pet file");
  for (const picture of Object.values(pet.images)) {
    if (!/^data:image\/(png|gif|webp|jpeg);base64,/.test(picture.src)) throw new Error("odd picture");
  }
  return { pet, hasChats: Boolean(mind?.messages?.length || mind?.prompt) };
}

function makeCard(file, { pet, hasChats }) {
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
  get.href = "pets/" + encodeURIComponent(file);
  get.download = file;
  get.textContent = "Download";
  get.setAttribute("aria-label", `Download ${pet.label}`);

  card.append(stage, name);
  if (hasChats) {
    const warning = document.createElement("p");
    warning.className = "warning";
    warning.textContent = "This file includes a prompt or saved chats.";
    card.append(warning);
  }
  card.append(get);
  return card;
}

async function start() {
  const results = await Promise.allSettled(PETS.map(readPet));
  const broken = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") list.append(makeCard(PETS[i], result.value));
    else broken.push(PETS[i]);
  });
  if (broken.length) {
    const problem = document.getElementById("problem");
    problem.textContent = location.protocol === "file:"
      ? "The pets only show up once this page is online."
      : "These pets couldn't be loaded: " + broken.join(", ");
    problem.hidden = false;
  }
}

// On GitHub Pages, the address says which project the page belongs to
const owner = location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
if (owner) {
  const project = location.pathname.split("/")[1] || `${owner}.github.io`;
  const contact = document.getElementById("contact");
  contact.querySelector("a").href = `https://github.com/${owner}/${project}/issues`;
  contact.hidden = false;
}

start();
