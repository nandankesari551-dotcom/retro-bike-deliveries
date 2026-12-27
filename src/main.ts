import * as THREE from "three";
import "./style.css";

const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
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
const bike = { x: 900, y: 600, angle: 0, speed: 0 };
const mission: Mission = {
  pickup: { x: 420, y: 310 },
  dropoff: { x: 1430, y: 920 },
  cargo: "Bakery",
  active: "pickup",
};
const pickups: Point[] = [{ x:420,y:310 },{ x:1380,y:300 },{ x:310,y:930 },{ x:1510,y:620 }];
const dropoffs: Point[] = [{ x:1430,y:920 },{ x:760,y:220 },{ x:1050,y:1030 },{ x:210,y:560 }];
const cargos: Cargo[] = ["Package", "Bakery", "Hot meal"];

let running = false;
let paused = false;
let timeLeft = 60;
let coins = 0;
let reputation = 0;
let cargoFragility = 100;
let rain = false;
let last = performance.now();

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x79c5dc);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x79c5dc, 850, 1700);
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 1, 2600);

scene.add(new THREE.HemisphereLight(0xfff1bc, 0x497c78, 2.2));
const sun = new THREE.DirectionalLight(0xfff1c4, 3.2);
sun.position.set(-500, 900, 300);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -900;
sun.shadow.camera.right = 900;
sun.shadow.camera.top = 900;
sun.shadow.camera.bottom = -900;
scene.add(sun);

const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(world.width, world.height),
  new THREE.MeshStandardMaterial({ color: 0x65a867, roughness: 0.9 }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

function box(w:number,h:number,d:number,color:number,x:number,y:number,z:number) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w,h,d),
    new THREE.MeshStandardMaterial({ color, roughness:0.78 }),
  );
  mesh.position.set(x,y,z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

function plane(w:number,d:number,color:number,x:number,z:number,y=0.8) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w,d),
    new THREE.MeshStandardMaterial({ color, roughness:0.95 }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x,y,z);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Colorful Porto Bella streets, waterfront and plazas.
plane(world.width, 180, 0xd9bd91, 900, 265);
plane(world.width, 190, 0xd9bd91, 900, 845);
plane(240, world.height, 0xd9bd91, 640, 600);
plane(210, world.height, 0xd9bd91, 1275, 600);
plane(world.width, 90, 0x4a9db0, 900, 1140);
plane(world.width, 34, 0xf1dd78, 900, 1090);

const buildingColors = [0xe76f51,0xf4a261,0xe9c46a,0x7fc8a9,0x70a1d7,0xb983cf];
const buildings = [
  [130,410,260,90,230],[1340,390,330,90,220],[820,105,190,90,360],
  [90,720,280,90,240],[1370,730,280,90,250],[950,1080,210,90,260],
];
for (let i=0;i<buildings.length;i++) {
  const [x,z,w,h,d] = buildings[i];
  box(w,h,d,buildingColors[i%buildingColors.length],x,h/2,z);
  box(w*0.55,30,d+4,0xf8e8c8,x,h+15,z);
  for (let wx=-w*.28; wx<=w*.28; wx+=w*.28) {
    box(24,30,4,0x315c70,x+wx,h*.55,z-d/2-3);
  }
}

for (let i=0;i<18;i++) {
  const x=(i*137+80)%world.width;
  const z=(i%2 ? 180 : 970);
  box(12,70,12,0x9a5b35,x,35,z);
  const crown=new THREE.Mesh(new THREE.SphereGeometry(38,12,8),new THREE.MeshStandardMaterial({color:i%3===0?0x55ad62:0x77c778}));
  crown.position.set(x,78,z); crown.castShadow=true; scene.add(crown);
}

const bikeModel=new THREE.Group();
scene.add(bikeModel);
function bikeBox(w:number,h:number,d:number,color:number,x:number,y:number,z:number) {
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.45}));
  m.position.set(x,y,z);m.castShadow=true;bikeModel.add(m);return m;
}
bikeBox(72,18,30,0xe94f37,0,23,0);
bikeBox(38,14,28,0xf8d56b,-8,38,0);
bikeBox(18,12,32,0x263638,28,36,0);
bikeBox(18,42,8,0x263638,34,55,0);
for (const x of [-28,28]) {
  const wheel=new THREE.Mesh(new THREE.CylinderGeometry(16,16,8,18),new THREE.MeshStandardMaterial({color:0x24343a}));
  wheel.rotation.z=Math.PI/2;wheel.position.set(x,16,0);wheel.castShadow=true;bikeModel.add(wheel);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(5,5,9,12),new THREE.MeshStandardMaterial({color:0xdcc9a3}));
  hub.rotation.z=Math.PI/2;hub.position.set(x,16,0);bikeModel.add(hub);
}

const traffic = [
  {x:250,y:600,angle:0,speed:1.1,color:0x55bde7},
  {x:1200,y:350,angle:Math.PI,speed:.8,color:0xffd166},
  {x:900,y:850,angle:Math.PI/2,speed:.9,color:0xef476f},
];
const cars=traffic.map(car=>{
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(58,24,34),new THREE.MeshStandardMaterial({color:car.color,roughness:.5}));
  body.position.y=16;body.castShadow=true;g.add(body);
  const roof=new THREE.Mesh(new THREE.BoxGeometry(30,18,30),new THREE.MeshStandardMaterial({color:0xcde9ef}));
  roof.position.set(-4,34,0);roof.castShadow=true;g.add(roof);
  scene.add(g);return g;
});

const pedestrianModels:THREE.Group[]=[];
[{x:510,y:590},{x:1120,y:560},{x:720,y:280}].forEach((p,i)=>{
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(7,18,4,8),new THREE.MeshStandardMaterial({color:[0xdd6a45,0x7a9de8,0x55aa70][i]}));
  body.position.y=18;body.castShadow=true;g.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(8,12,8),new THREE.MeshStandardMaterial({color:0xf0c6a2}));
  head.position.y=42;g.add(head);
  g.position.set(p.x,0,p.y);scene.add(g);pedestrianModels.push(g);
});

const marker=new THREE.Group();
const ring=new THREE.Mesh(new THREE.TorusGeometry(42,5,8,32),new THREE.MeshStandardMaterial({color:0xffbd59,emissive:0x553300}));
ring.rotation.x=Math.PI/2;ring.position.y=8;marker.add(ring);
const beacon=new THREE.Mesh(new THREE.ConeGeometry(13,38,16),new THREE.MeshStandardMaterial({color:0xffd166,emissive:0x665500}));
beacon.position.y=58;marker.add(beacon);scene.add(marker);

const rainPoints=new THREE.Points(
  new THREE.BufferGeometry(),
  new THREE.PointsMaterial({color:0xcaf0f8,size:3,transparent:true,opacity:.7}),
);
scene.add(rainPoints);

addEventListener("keydown",(event)=>{
  keys.add(event.key.toLowerCase());
  if(event.key==="Escape") paused=!paused;
  if(event.key.toLowerCase()==="e"&&running) interact();
});
addEventListener("keyup",(event)=>keys.delete(event.key.toLowerCase()));
startButton.addEventListener("click",()=>{
  overlay.classList.add("hidden");running=true;last=performance.now();requestAnimationFrame(loop);
});
addEventListener("resize",()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight,false);
});

function distance(a:Point,b:Point){return Math.hypot(a.x-b.x,a.y-b.y);}
function interact(){
  if(mission.active==="pickup"&&distance(bike,mission.pickup)<58){
    mission.active="delivery";cargoFragility=100;
  }else if(mission.active==="delivery"&&distance(bike,mission.dropoff)<58){
    coins+= (mission.cargo==="Hot meal"?35:25)+Math.max(0,Math.round(timeLeft));
    reputation+=mission.cargo==="Bakery"?2:1;timeLeft=Math.min(90,timeLeft+18);
    mission.active="pickup";
    mission.pickup=pickups[Math.floor(Math.random()*pickups.length)];
    mission.dropoff=dropoffs[Math.floor(Math.random()*dropoffs.length)];
    mission.cargo=cargos[Math.floor(Math.random()*cargos.length)];
  }
  updateHud();
}
function updateHud(){
  timeEl.textContent=String(Math.max(0,Math.ceil(timeLeft)));
  coinsEl.textContent=String(coins);repEl.textContent=String(reputation);
  missionEl.textContent=mission.active==="pickup"
    ? `Find pickup · ${mission.cargo}`
    : `Deliver ${mission.cargo} · Fragility ${Math.round(cargoFragility)}%`;
}

function update(dt:number){
  if(!running||paused)return;
  timeLeft-=dt;
  if(timeLeft<=0){running=false;missionEl.textContent="SHIFT COMPLETE · reload to ride again";return;}
  rain=(performance.now()/1000%24)>17;
  const accelerate=keys.has("w")||keys.has("arrowup");
  const brake=keys.has(" ")||keys.has("s")||keys.has("arrowdown");
  const left=keys.has("a")||keys.has("arrowleft");
  const right=keys.has("d")||keys.has("arrowright");
  if(accelerate)bike.speed+=170*dt;
  if(brake)bike.speed*=Math.pow(.15,dt);
  bike.speed-=bike.speed*(rain?.22:.12)*dt;
  bike.speed=Math.max(-90,Math.min(rain?260:320,bike.speed));
  if(Math.abs(bike.speed)>8){
    const steer=(left?-1:0)+(right?1:0);
    bike.angle+=steer*dt*2.1*Math.min(1,Math.abs(bike.speed)/100);
  }
  bike.x=Math.max(30,Math.min(world.width-30,bike.x+Math.cos(bike.angle)*bike.speed*dt));
  bike.y=Math.max(30,Math.min(world.height-30,bike.y-Math.sin(bike.angle)*bike.speed*dt));
  if(mission.active==="delivery"&&(mission.cargo==="Bakery"||mission.cargo==="Hot meal")){
    cargoFragility=Math.max(0,cargoFragility-Math.abs(bike.speed)*dt*.018);
  }
  traffic.forEach((car,i)=>{
    car.x+=Math.cos(car.angle)*car.speed*35*dt;
    car.y+=-Math.sin(car.angle)*car.speed*35*dt;
    if(car.x<-30)car.x=world.width+30;if(car.x>world.width+30)car.x=-30;
    if(car.y<-30)car.y=world.height+30;if(car.y>world.height+30)car.y=-30;
    cars[i].position.set(car.x,0,car.y);
    cars[i].rotation.y=-car.angle;
  });
  updateHud();
}

function render(now:number){
  bikeModel.position.set(bike.x,0,bike.y);
  bikeModel.rotation.y=-bike.angle;
  bikeModel.rotation.z=Math.abs(bike.speed)>20?Math.sin(now*.008)*.015*Math.min(1,Math.abs(bike.speed)/200):0;
  const targetPoint=mission.active==="pickup"?mission.pickup:mission.dropoff;
  marker.position.set(targetPoint.x,0,targetPoint.y);
  ((marker.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial).color.set(mission.active==="pickup"?0xffbd59:0x72d572);
  marker.position.y=Math.sin(now*.004)*4;

  const forward=new THREE.Vector3(Math.cos(bike.angle),0,-Math.sin(bike.angle));
  const desired=camera.position.clone();
  desired.set(bike.x-forward.x*280,190,bike.y-forward.z*280);
  camera.position.lerp(desired,rain?.12:.2);
  camera.lookAt(bike.x,24,bike.y);
  pedestrianModels.forEach((p,i)=>p.rotation.y=Math.sin(now*.001+i)*.25);

  rainPoints.visible=rain;
  if(rain){
    const arr=new Float32Array(300*3);
    for(let i=0;i<300;i++){arr[i*3]=(i*79)%700+camera.position.x-350;arr[i*3+1]=(i*53+now*.12)%250;arr[i*3+2]=(i*131)%700+camera.position.z-350;}
    rainPoints.geometry.setAttribute("position",new THREE.BufferAttribute(arr,3));
  }
  renderer.render(scene,camera);
}

function loop(now:number){
  const dt=Math.min(.033,(now-last)/1000);last=now;
  update(dt);render(now);
  if(running)requestAnimationFrame(loop);else render(now);
}

updateHud();
render(performance.now());
