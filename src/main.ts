import "./style.css";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
const ctx = canvas.getContext("2d")!;
const timeEl = document.querySelector<HTMLElement>("#time")!;
const coinsEl = document.querySelector<HTMLElement>("#coins")!;
const repEl = document.querySelector<HTMLElement>("#rep")!;
const missionEl = document.querySelector<HTMLElement>("#mission")!;
const overlay = document.querySelector<HTMLElement>("#start")!;
const startButton = document.querySelector<HTMLButtonElement>("#startButton")!;

type Point = { x: number; y: number };
type Cargo = "Package" | "Bakery" | "Hot meal";
type Mission = { pickup: Point; dropoff: Point; cargo: Cargo; active: "pickup" | "delivery" };

const world = { width: 1800, height: 1200 };
const keys = new Set<string>();
const bike = { x: 900, y: 600, angle: 0, speed: 0, radius: 16 };
const mission: Mission = {
  pickup: { x: 420, y: 310 },
  dropoff: { x: 1430, y: 920 },
  cargo: "Bakery",
  active: "pickup",
};
const pickups: Point[] = [
  { x: 420, y: 310 }, { x: 1380, y: 300 }, { x: 310, y: 930 }, { x: 1510, y: 620 },
];
const dropoffs: Point[] = [
  { x: 1430, y: 920 }, { x: 760, y: 220 }, { x: 1050, y: 1030 }, { x: 210, y: 560 },
];
const traffic = [
  { x: 250, y: 600, angle: 0, speed: 1.1 }, { x: 1200, y: 350, angle: Math.PI, speed: 0.8 },
  { x: 900, y: 850, angle: Math.PI / 2, speed: 0.9 },
];
const pedestrians: Point[] = [{ x: 510,y: 590 }, { x: 1120,y: 560 }, { x: 720,y: 280 }];

let running = false;
let paused = false;
let timeLeft = 60;
let coins = 0;
let reputation = 0;
let cargoFragility = 100;
let rain = false;
let last = performance.now();

addEventListener("keydown", (event) => {
  keys.add(event.key.toLowerCase());
  if (event.key === "Escape") paused = !paused;
  if (event.key.toLowerCase() === "e" && running) interact();
});
addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
startButton.addEventListener("click", () => {
  overlay.classList.add("hidden");
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
});

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function interact() {
  if (mission.active === "pickup" && distance(bike, mission.pickup) < 55) {
    mission.active = "delivery";
    cargoFragility = 100;
    missionEl.textContent = `Deliver ${mission.cargo} · Fragility ${Math.round(cargoFragility)}%`;
  } else if (mission.active === "delivery" && distance(bike, mission.dropoff) < 55) {
    const bonus = mission.cargo === "Hot meal" ? 35 : 25;
    coins += bonus + Math.max(0, Math.round(timeLeft));
    reputation += mission.cargo === "Bakery" ? 2 : 1;
    timeLeft = Math.min(90, timeLeft + 18);
    mission.active = "pickup";
    mission.pickup = pickups[Math.floor(Math.random() * pickups.length)];
    mission.dropoff = dropoffs[Math.floor(Math.random() * dropoffs.length)];
    const cargos: Cargo[] = ["Package", "Bakery", "Hot meal"];
    mission.cargo = cargos[Math.floor(Math.random() * cargos.length)];
  }
  updateHud();
}

function updateHud() {
  timeEl.textContent = String(Math.max(0, Math.ceil(timeLeft)));
  coinsEl.textContent = String(coins);
  repEl.textContent = String(reputation);
  if (mission.active === "pickup") missionEl.textContent = `Find pickup · ${mission.cargo}`;
  else missionEl.textContent = `Deliver ${mission.cargo} · Fragility ${Math.round(cargoFragility)}%`;
}

function update(dt: number) {
  if (!running || paused) return;
  timeLeft -= dt;
  if (timeLeft <= 0) {
    running = false;
    missionEl.textContent = "SHIFT COMPLETE · reload to ride again";
    return;
  }
  rain = (performance.now() / 1000 % 24) > 17;
  const accelerate = keys.has("w") || keys.has("arrowup");
  const brake = keys.has(" ") || keys.has("s") || keys.has("arrowdown");
  const left = keys.has("a") || keys.has("arrowleft");
  const right = keys.has("d") || keys.has("arrowright");
  if (accelerate) bike.speed += 170 * dt;
  if (brake) bike.speed *= Math.pow(0.15, dt);
  bike.speed -= bike.speed * (rain ? 0.22 : 0.12) * dt;
  bike.speed = Math.max(-90, Math.min(rain ? 260 : 320, bike.speed));
  if (Math.abs(bike.speed) > 8) {
    const steering = (left ? -1 : 0) + (right ? 1 : 0);
    bike.angle += steering * dt * 2.1 * Math.min(1, Math.abs(bike.speed) / 100);
  }
  const dx = Math.cos(bike.angle) * bike.speed * dt;
  const dy = Math.sin(bike.angle) * bike.speed * dt;
  bike.x = Math.max(20, Math.min(world.width - 20, bike.x + dx));
  bike.y = Math.max(20, Math.min(world.height - 20, bike.y + dy));
  if (mission.active === "delivery" && (mission.cargo === "Bakery" || mission.cargo === "Hot meal")) {
    cargoFragility -= Math.abs(bike.speed) * dt * 0.018;
    cargoFragility = Math.max(0, cargoFragility);
  }
  for (const car of traffic) {
    car.x += Math.cos(car.angle) * car.speed * 35 * dt;
    car.y += Math.sin(car.angle) * car.speed * 35 * dt;
    if (car.x < -30) car.x = world.width + 30;
    if (car.x > world.width + 30) car.x = -30;
    if (car.y < -30) car.y = world.height + 30;
    if (car.y > world.height + 30) car.y = -30;
  }
  updateHud();
}

function rect(x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawWorld() {
  const camera = {
    x: Math.max(0, Math.min(world.width - canvas.width, bike.x - canvas.width / 2)),
    y: Math.max(0, Math.min(world.height - canvas.height, bike.y - canvas.height / 2)),
  };
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  rect(0, 0, world.width, world.height, "#85aaa1");
  rect(0, 0, world.width, 90, "#d2c69a");
  rect(0, 1110, world.width, 90, "#c7b98d");

  ctx.fillStyle = "#d2c1a2";
  ctx.fillRect(0, 180, world.width, 170);
  ctx.fillRect(0, 760, world.width, 190);
  ctx.fillRect(520, 0, 240, world.height);
  ctx.fillRect(1170, 0, 210, world.height);
  ctx.fillStyle = "#bdb095";
  for (let y = 190; y < 340; y += 24) for (let x = 0; x < world.width; x += 52) ctx.fillRect(x, y, 38, 8);
  for (let y = 770; y < 940; y += 24) for (let x = 0; x < world.width; x += 52) ctx.fillRect(x, y, 38, 8);

  ctx.fillStyle = "#b56e59";
  ctx.fillRect(70, 410, 280, 230);
  ctx.fillRect(1340, 390, 330, 180);
  ctx.fillStyle = "#d99762";
  ctx.fillRect(90, 430, 240, 190);
  ctx.fillRect(1370, 410, 270, 140);
  ctx.fillStyle = "#4d7b78";
  ctx.fillRect(100, 470, 55, 70);
  ctx.fillRect(270, 470, 55, 70);
  ctx.fillRect(1390, 450, 60, 60);
  ctx.fillRect(1530, 450, 60, 60);

  ctx.fillStyle = "#3e6b67";
  for (const p of [{x:830,y:220},{x:820,y:980},{x:1460,y:1050},{x:180,y:1050}]) {
    ctx.beginPath(); ctx.arc(p.x, p.y, 36, 0, Math.PI * 2); ctx.fill();
  }

  drawMarker(mission.active === "pickup" ? mission.pickup : mission.dropoff, mission.active === "pickup" ? "#efaa43" : "#78b84f");
  for (const p of pedestrians) {
    ctx.fillStyle = "#e8c49a"; ctx.beginPath(); ctx.arc(p.x,p.y,8,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#dd6a45"; ctx.fillRect(p.x-7,p.y+5,14,16);
  }
  for (const car of traffic) {
    ctx.save(); ctx.translate(car.x, car.y); ctx.rotate(car.angle);
    ctx.fillStyle="#e8e0c8"; ctx.fillRect(-20,-11,40,22);
    ctx.fillStyle="#263538"; ctx.fillRect(-13,-13,8,26); ctx.fillRect(9,-13,8,26);
    ctx.restore();
  }

  ctx.save(); ctx.translate(bike.x,bike.y); ctx.rotate(bike.angle);
  ctx.fillStyle="#263538"; ctx.fillRect(-12,-7,24,14);
  ctx.fillStyle="#e65e3f"; ctx.fillRect(-8,-10,16,20);
  ctx.fillStyle="#f3dfbd"; ctx.fillRect(7,-6,5,12);
  ctx.restore();

  if (rain) {
    ctx.strokeStyle = "rgba(210,235,240,.45)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 180; i++) {
      const x = (i * 83 + performance.now() * 0.05) % world.width;
      const y = (i * 47 + performance.now() * 0.18) % world.height;
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x-8,y+18); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawMarker(point: Point, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(point.x, point.y, 35 + Math.sin(performance.now()/180)*4, 0, Math.PI*2);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(point.x,point.y-55); ctx.lineTo(point.x-12,point.y-75); ctx.lineTo(point.x+12,point.y-75); ctx.closePath(); ctx.fill();
}

function render() {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  drawWorld();
  if (rain) {
    ctx.fillStyle="rgba(70,95,110,.18)";
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }
}

function loop(now: number) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  if (running) requestAnimationFrame(loop);
  else render();
}

updateHud();
render();
