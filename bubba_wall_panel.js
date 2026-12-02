import * as THREE from 'three';
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {EXRLoader} from 'three/addons/loaders/EXRLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';

// ============ EDIT ME: assets & content ============
// Any missing file falls back to a simple built-in shape, so it always runs.
// s = scale, ry = rotation (radians) if a downloaded model comes in too big/small/rotated.
const A = {hdri:'assets/hdri/industrial_pipe_and_valve_01_1k.exr', floorTex:'assets/tex/floor', worker:'assets/models/Handyman_full_ver1_ue4.fbx', workerScale:1,
  workerWalk:'assets/models/Handyman_walking_animation_ue4.fbx', workerIdle:'assets/models/Handyman_idle1_animation_ue4.fbx', workerRy:0, workerHeight:2.3,
  // optional realistic models (leave files out to use the built-in shapes)
  cabinet:'assets/models/cabinet.glb', cabRy:Math.PI/2,   // front must face +x for the LEFT wall; try 0, Math.PI, -Math.PI/2 if wrong
  transformer:'assets/models/transformer.glb', transRy:0};
const BAD = [
 {x:-13.2,z:-3,r:.65,model:'assets/models/live_wire.glb',s:1,ry:0,fb:fbWire,src:[-12.95,.069,-2.982],type:'arc',
  title:'Exposed live wire',body:'Damaged insulation leaves live conductors exposed. Brushing past one can send current through your body.',
  stat:'[ADD SOURCED STAT]',fix:'Right way: inspect cables, replace damaged leads, never work near exposed conductors.'},
 {x:-13.15,z:5,r:2.2,model:'assets/models/machine.glb',s:1,ry:0,h:2.4,fb:fbMachine,src:[-14.3,.08,5],type:'ground',
  title:'Energized water beneath electrical panels',body:'Water has entered the electrical installation. In this training scenario an insulation fault and failed protective bonding energize the wet area. Entering it can cause a potentially fatal shock.',
  stat:'[ADD SOURCED STAT]',fix:'Right way: verified earth ground, GFCI protection, dry floor, regular grounding tests.'},
 {x:-16.5,z:-7,r:1.8,wallPanel:true,model:'assets/models/electric_cabinet__schaltschrank.glb',s:1,ry:Math.PI/2,h:1.45,fb:fbPanel,src:[-16.2,1.65,-7],type:'arc',
  title:'Open, unguarded panel',body:'Live bus bars behind a missing cover can be touched or arc over to you.',
  stat:'[ADD SOURCED STAT]',fix:'Right way: covers closed, lockout/tagout, qualified persons only.'}
];
const GOOD = [
 {x:8,z:-4,r:2.2,model:'assets/models/Cable+Tray.fbx',s:1,ry:0,fb:fbTray,text:'Insulated cables in supported trays, out of reach.'},
 {x:8,z:4,r:2.2,model:'assets/models/loto.glb',s:1,ry:0,fb:fbLoto,text:'Lockout/tagout: isolate, lock, tag, test before work.'}
];
// ===================================================

const $ = id => document.getElementById(id), V = (x,y,z) => new THREE.Vector3(x,y,z);
const R = new THREE.WebGLRenderer({antialias:true});
R.setPixelRatio(Math.min(devicePixelRatio,2)); R.setSize(innerWidth,innerHeight);
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.2; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(R.domElement);
let hdriTex=null;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9bbbd1); scene.fog = new THREE.Fog(0xb5cbd8,65,145);
// Procedural daylight panorama, independent of the electrical supply.
const skyCanvas=document.createElement('canvas');skyCanvas.width=2048;skyCanvas.height=1024;
const skyCtx=skyCanvas.getContext('2d');const skyGradient=skyCtx.createLinearGradient(0,0,0,1024);
for(const [t,c] of [[0,'#427eaf'],[.30,'#79abd0'],[.49,'#cbdce5'],[.55,'#c0c8c9'],[1,'#899497']])skyGradient.addColorStop(t,c);
skyCtx.fillStyle=skyGradient;skyCtx.fillRect(0,0,2048,1024);
let skySeed=7821;function skyRandom(){skySeed=(Math.imul(skySeed,1664525)+1013904223)>>>0;return skySeed/4294967296;}
for(let i=0;i<20;i++){const x=skyRandom()*2048,y=150+skyRandom()*275,w=70+skyRandom()*160;for(let j=0;j<12;j++){const cx=x+(skyRandom()-.5)*w*2,cy=y+(skyRandom()-.5)*26,r=20+skyRandom()*55;for(const wrap of [-2048,0,2048]){skyCtx.save();skyCtx.translate(cx+wrap,cy);skyCtx.scale(1,.35);const g=skyCtx.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,'rgba(255,255,255,.18)');g.addColorStop(1,'rgba(255,255,255,0)');skyCtx.fillStyle=g;skyCtx.fillRect(-r,-r,r*2,r*2);skyCtx.restore();}}}
const daylightSky=new THREE.CanvasTexture(skyCanvas);daylightSky.mapping=THREE.EquirectangularReflectionMapping;daylightSky.colorSpace=THREE.SRGBColorSpace;scene.background=daylightSky;
const cam = new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.1,180);
const pm = new THREE.PMREMGenerator(R);
scene.environment = pm.fromScene(new RoomEnvironment(),.04).texture; scene.environmentIntensity = 1.4;
(A.hdri.endsWith('.exr')?new EXRLoader():new RGBELoader()).load(A.hdri, t => {t.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pm.fromEquirectangular(t).texture; hdriTex=t;$('debugLog').textContent+=' | HDRI: loaded (press B to preview it)';}, undefined, e => {$('debugLog').textContent+=' | HDRI: NOT loaded, using default lighting (check file name/folder)';console.warn('HDRI failed',A.hdri,e)});
const comp = new EffectComposer(R); comp.addPass(new RenderPass(scene,cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.3,.6,.85); comp.addPass(bloom); comp.addPass(new OutputPass());

// materials & helpers
const M = (c,r=.7,m=0) => new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:m});
function mk(g,w,h,d,c,x,y,z,r=.7,m=0){const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),M(c,r,m));o.position.set(x,y,z);g.add(o);return o}
const shadows = o => o.traverse(c => {if(c.isMesh){c.castShadow=c.receiveShadow=true}});
// Static equipment collision: horizontal player capsule approximation.
// Floor markings, puddles and low cables remain traversable.
const solidBoxes = [];
const playerRadius = .42, playerHeight = 2.15;
function registerSolid(object, perMesh = false){
  object.updateWorldMatrix(true,true);
  const add = part => {
    const b = new THREE.Box3().setFromObject(part);
    if(!b.isEmpty() && b.max.y > .18 && b.min.y < playerHeight)
      solidBoxes.push(b);
  };
  if(perMesh) object.traverse(part => { if(part.isMesh) add(part); });
  else add(object);
}
// A swinging door can overlap a stationary capsule. Allow escape from that
// overlap, but never allow a fresh penetration of a solid door or equipment.
function boxOverlapsPlayer(b,x,z){
  const cx=THREE.MathUtils.clamp(x,b.min.x,b.max.x);
  const cz=THREE.MathUtils.clamp(z,b.min.z,b.max.z);
  return (x-cx)**2+(z-cz)**2 < playerRadius**2;
}
function blocked(x,z){
  if(!insideWalkArea(x,z)){
    // Recover toward the centre of the entrance opening if the player was
    // stranded outside its narrow permitted band by a previous door swing.
    const recovering=Math.abs(P.position.z-D)<=playerRadius+.001 &&
      !insideWalkArea(P.position.x,P.position.z) &&
      Math.abs(x)<Math.abs(P.position.x) && Math.abs(z-P.position.z)<1e-6;
    if(!recovering)return true;
  }
  return solidBoxes.some(b => {
    if(!boxOverlapsPlayer(b,x,z))return false;
    const d=doors.find(v=>v.collider===b);
    if(d&&d.open&&boxOverlapsPlayer(b,P.position.x,P.position.z))return false;
    return true;
  });
}
function movePlayer(dx,dz){
  // Small substeps prevent tunnelling; independent axes allow wall sliding.
  const steps = Math.max(1,Math.ceil(Math.hypot(dx,dz)/.08));
  let moved=false;
  for(let i=0;i<steps;i++){
    const x=THREE.MathUtils.clamp(P.position.x+dx/steps,-W+playerRadius,W-playerRadius);
    if(x!==P.position.x && !blocked(x,P.position.z)){P.position.x=x;moved=true;}
    const z=THREE.MathUtils.clamp(P.position.z+dz/steps,s04.active?-D-7.5:-D-2.7,D+15.0);
    if(z!==P.position.z && !blocked(P.position.x,z)){P.position.z=z;moved=true;}
  }
  return moved;
}
const gl = new GLTFLoader();
const load = (p,fb) => new Promise(res => gl.load(p, g => res(g), undefined, () => res({scene:fb(),animations:[],fallback:true})));
async function place(p,fb,x,z,s=1,ry=0,hgt=0){if(p.endsWith('Cable+Tray.fbx'))return installImportedTray(x,z);if(p.endsWith('loto.glb'))return installTrainingStation(x,z,fb);const g=p.endsWith('live_wire.glb')?{scene:fbWire(),fallback:true}:await load(p,fb),o=g.scene,nm=p.split('/').pop();o.rotation.y=nm==='electric_cabinet__schaltschrank.glb'&&!g.fallback?0:ry;o.scale.setScalar(s);
 const rep=t=>{$('debugLog').textContent+=' | '+nm+': '+t};
 if(!g.fallback){o.updateMatrixWorld(true);const r=new THREE.Box3().setFromObject(o).getSize(V(0,0,0));rep('raw '+r.x.toFixed(2)+'x'+r.y.toFixed(2)+'x'+r.z.toFixed(2))}else rep('built-in');
 if(!g.fallback&&hgt){o.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(o);o.scale.multiplyScalar(hgt/(b.max.y-b.min.y));o.updateMatrixWorld(true);b.setFromObject(o);o.position.set(x-(b.min.x+b.max.x)/2,-b.min.y,z-(b.min.z+b.max.z)/2)}
 else o.position.set(x,0,z);
 shadows(o);scene.add(o);
 if(nm==='electric_cabinet__schaltschrank.glb'){
 // Scan is already shallow along X; its visible surface faces +X.
 if(g.fallback){o.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(o);o.scale.multiplyScalar(hgt/(b.max.y-b.min.y));}
 o.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(o);
 o.position.x+=-W+.035-b.min.x;o.position.y+=1.06-b.min.y;o.position.z+=z-(b.min.z+b.max.z)/2;
 o.updateMatrixWorld(true);b=new THREE.Box3().setFromObject(o);
 const centerZ=(b.min.z+b.max.z)/2,h=b.max.y-b.min.y,w=b.max.z-b.min.z, depth=b.max.x+W;
 const backBox=new THREE.Group(),cy=b.min.y+h/2, cx=-W+depth/2;
 // Thin metal enclosure sides extend from wall to face, enclosing the scan edges.
 mk(backBox,.035,h+.08,w+.08,0x66727b,-W+.0175,cy,centerZ);
 for(const side of [-1,1]){
  mk(backBox,depth,.035,w+.08,0x879097,cx,cy+side*(h/2+.022),centerZ,.65,.3);
  mk(backBox,depth,h+.08,.035,0x879097,cx,cy,centerZ+side*(w/2+.022),.65,.3);
 }
 const hazard=BAD.find(h=>h.wallPanel);scene.add(backBox);shadows(backBox);registerSolid(backBox,true);
 hazard.contactBox=new THREE.Box3(V(-W,b.min.y,centerZ-w/2-.04),V(b.max.x,b.max.y,centerZ+w/2+.04));hazard.x=b.max.x;hazard.z=centerZ;hazard.src=[b.max.x+.025,Math.min(b.max.y,1.65),hazard.z];hazard.inspectBox=b.clone();
 registerSolid(o);return;
 }
 if(nm!=='live_wire.glb')registerSolid(o,true)}
const tl = new THREE.TextureLoader();
function floorMat(tint){const m=M(tint,.85);
 [['_diff','map'],['_nor','normalMap'],['_rough','roughnessMap']].forEach(([s,k])=>tl.load(`${A.floorTex}${s}.jpg`,t=>{t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(5,7);if(k==='map')t.colorSpace=THREE.SRGBColorSpace;m[k]=t;m.needsUpdate=true},undefined,()=>{}));return m}

// room
const W=17,D=13,room=new THREE.Group(); scene.add(room);
let mainsOn=true, lightLevel=1; const backupLights=[], maintainedMaterials=new Set();
[[-W/2,0x9aa1aa],[W/2,0x8fa89a]].forEach(([x,c])=>{const f=new THREE.Mesh(new THREE.PlaneGeometry(W,D*2),floorMat(c));f.rotation.x=-Math.PI/2;f.position.x=x;f.receiveShadow=true;room.add(f)});
mk(room,.2,.02,D*2,0xffd400,0,.01,0,.6);
const leftWall=mk(room,.4,6,D*2,0x7f8998,-W-.2,3,0,.9),rightWall=mk(room,.4,6,D*2,0x7f8998,W+.2,3,0,.9);const rearWalls=[];
// Industrial pitched roof: steel portal frames, longitudinal purlins and corrugated cladding.
const roofFrames=new THREE.Group(),roofSkin=new THREE.Group();room.add(roofFrames,roofSkin);
const eave=6.03,ridge=8.35,span=W+.42, slope=Math.atan2(ridge-eave,span);
function roofBeam(g,a,b,w,d,color){const v=b.clone().sub(a);const m=mk(g,w,v.length(),d,color,0,0,0,.46,.65);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());return m;}
for(const z of [-12.7,-6.35,0,6.35,12.7]){
 for(const side of [-1,1]){roofBeam(roofFrames,V(side*span,eave,z),V(0,ridge,z),.26,.35,0x52616e);roofBeam(roofFrames,V(side*W,5.72,z),V(side*W,6.20,z),.31,.42,0x495763);}
 roofBeam(roofFrames,V(-span,eave,z),V(span,eave,z),.14,.23,0x586571);
 for(const x of [-11,-5.5,0,5.5,11])roofBeam(roofFrames,V(x,eave,z),V(x,ridge-Math.abs(x)/span*(ridge-eave),z),.085,.10,0x687785);
}
for(let x=-span;x<=span+.01;x+=span/6){const y=ridge-Math.abs(x)/span*(ridge-eave);mk(roofFrames,.12,.14,27,0x677784,x,y+.09,0,.5,.6);}
for(const side of [-1,1]){
 const g=new THREE.Group();g.position.set(side*span/2,(ridge+eave)/2+.17,0);g.rotation.z=-side*slope;roofSkin.add(g);
 const len=Math.hypot(span,ridge-eave);mk(g,len,.10,27.1,0x687b89,0,0,0,.55,.55);
 for(let x=-len/2+.13;x<len/2;x+=.38)mk(g,.065,.075,27.1,0x8797a2,x,.07,0,.48,.55);
 mk(roofSkin,.25,.20,27.3,0x566572,side*span,eave+.07,0,.5,.6);
}
mk(roofSkin,.43,.18,27.3,0x8797a2,0,ridge+.24,0,.5,.6);
shadows(roofFrames);shadows(roofSkin);
// Permanent roof. Automatically fade only the cladding if it blocks the interior camera.
const roofRay=new THREE.Raycaster();
const roofMaterials=new Set();roofSkin.traverse(o=>{if(o.isMesh){for(const m of Array.isArray(o.material)?o.material:[o.material])roofMaterials.add(m);}});
let roofOccluded=false;
function updateRoofVisibility(){
 const target=inspectMode?inspectCenter():orbitTarget;
 const dir=target.clone().sub(cam.position),distance=dir.length();
 roofRay.set(cam.position,dir.normalize());roofRay.far=distance;
 const blocked=roofRay.intersectObject(roofSkin,true).length>0;
 if(blocked===roofOccluded)return;roofOccluded=blocked;
 for(const m of roofMaterials){m.opacity=blocked?.15:1;m.transparent=blocked;m.depthWrite=!blocked;m.needsUpdate=true;}
}
// Rear wall with two genuine openings; front and ceiling remain cutaway for camera.
const doors=[];
const doorWidth=1.8, doorHeight=2.9;
let wallStart=-W;
for(const x of [-10,10]){
  const edge=x-doorWidth/2;
  rearWalls.push(mk(room,edge-wallStart,6,.4,0x8a94a3,(edge+wallStart)/2,3,-D-.2,.9));
  rearWalls.push(mk(room,doorWidth,6-doorHeight,.4,0x8a94a3,x,(6+doorHeight)/2,-D-.2,.9));
  wallStart=x+doorWidth/2;
}
rearWalls.push(mk(room,W-wallStart,6,.4,0x8a94a3,(W+wallStart)/2,3,-D-.2,.9));
function exitSign(x, emergency, z=-D, front=false){
  const c=document.createElement('canvas');c.width=1024;c.height=420;const g=c.getContext('2d');
  g.fillStyle='#008e43';g.fillRect(0,0,1024,420);
  g.strokeStyle='#fff';g.lineWidth=10;g.strokeRect(10,10,1004,400);
  g.fillStyle='#fff';g.fillRect(32,30,302,360);
  g.fillStyle='#008e43';g.fillRect(190,65,105,288);
  g.beginPath();g.arc(143,102,27,0,Math.PI*2);g.fill();
  g.strokeStyle='#008e43';g.lineWidth=28;g.lineCap='round';g.lineJoin='round';
  g.beginPath();g.moveTo(145,145);g.lineTo(111,219);g.lineTo(59,287);g.moveTo(111,219);g.lineTo(180,246);g.lineTo(184,325);g.moveTo(145,145);g.lineTo(96,171);g.lineTo(65,209);g.moveTo(145,145);g.lineTo(205,178);g.lineTo(240,151);g.stroke();
  g.fillStyle='#fff';g.beginPath();g.moveTo(197,302);g.lineTo(250,302);g.lineTo(250,282);g.lineTo(287,319);g.lineTo(250,356);g.lineTo(250,336);g.lineTo(197,336);g.fill();
  g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';
  const lines=emergency?['ACİL ÇIKIŞ','EMERGENCY EXIT','ISSUE DE SECOURS']:['ANA GİRİŞ','MAIN ENTRANCE','ENTRÉE PRINCIPALE'];
  lines.forEach((t,i)=>{g.font=`bold ${i===0?79:65}px sans-serif`;g.fillText(t,670,82+i*128,630);});
  g.strokeStyle='#fff';g.lineWidth=3;[144,272].forEach(y=>{g.beginPath();g.moveTo(357,y);g.lineTo(990,y);g.stroke();});
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(3.3,1.35),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
  mk(room,3.42,1.47,.12,0xe9ecef,x,3.75,z+.035,.55);
  sign.position.set(x,3.75,z+.101);room.add(sign);
  if(emergency) maintainedMaterials.add(sign.material);
  mk(room,1.05,.12,.15,0xe5e7eb,x,4.56,z+.12);
}
function makeDoor(x,emergency){
  const frame=0x48535e;
  for(const side of [-1,1])mk(room,.12,doorHeight,.22,frame,x+side*(doorWidth/2-.06),doorHeight/2,-D);
  mk(room,doorWidth,.12,.22,frame,x,doorHeight-.06,-D);
  const hinge=new THREE.Group();hinge.position.set(x-doorWidth/2+.12,0,-D-.06);room.add(hinge);
  const width=doorWidth-.24;
  const leaf=mk(hinge,width,doorHeight-.15,.12,emergency?0x387454:0x526673,width/2,(doorHeight-.15)/2,0,.5,.25);
  mk(hinge,width*.75,.13,.18,0xc8ced4,width/2,1.1,.11,.35,.65);
  const collider=new THREE.Box3();solidBoxes.push(collider);
  const landing=new THREE.Mesh(new THREE.PlaneGeometry(2.7,3.1),floorMat(0x8c969b));landing.rotation.x=-Math.PI/2;landing.position.set(x,-.005,-D-1.55);landing.receiveShadow=true;room.add(landing);
  exitSign(x,emergency);doors.push({x,z:-D,hinge,leaf,collider,open:false,emergency});
  hinge.updateWorldMatrix(true,true);collider.setFromObject(leaf);
}
makeDoor(-10,true);makeDoor(10,true);
// Front entrance and vestibule. Low/cutaway front walls keep the existing camera usable.
const frontZ=D;
const frontWall=new THREE.Group();room.add(frontWall);
for(const side of [-1,1]){
 const w=W-doorWidth/2;
 const part=mk(frontWall,w,3.4,.4,0x8a94a3,side*(W+doorWidth/2)/2,1.7,D+.2,.9);
 registerSolid(part);
}
const lintel=mk(frontWall,doorWidth,.5,.4,0x8a94a3,0,3.15,D+.2);
for(const side of [-1,1])mk(room,.12,doorHeight,.22,0x48535e,side*(doorWidth/2-.06),doorHeight/2,D);
const entryHinge=new THREE.Group();entryHinge.position.set(-doorWidth/2+.12,0,D+.06);room.add(entryHinge);
const entryLeaf=mk(entryHinge,doorWidth-.24,doorHeight-.15,.12,0x526673,(doorWidth-.24)/2,(doorHeight-.15)/2,0,.5,.25);
mk(entryHinge,.25,.08,.16,0xc8ced4,1.3,1.1,.11,.35,.65);
const entryCollider=new THREE.Box3();solidBoxes.push(entryCollider);
entryHinge.updateWorldMatrix(true,true);entryCollider.setFromObject(entryLeaf);
doors.push({x:0,z:D,hinge:entryHinge,leaf:entryLeaf,collider:entryCollider,open:false,emergency:false});
exitSign(0,false,D+.3,true);
const entranceSign=room.children.filter(o=>o.isMesh&&o.geometry.type==='PlaneGeometry').at(-1);if(entranceSign){const inside=entranceSign.clone();inside.rotation.y=Math.PI;inside.position.z=D-.27;room.add(inside);}
const vestibule=new THREE.Mesh(new THREE.PlaneGeometry(8,5.5),floorMat(0x9ba5ad));vestibule.rotation.x=-Math.PI/2;vestibule.position.set(0,-.005,D+2.75);room.add(vestibule);
for(const side of [-1,1]){const wall=mk(room,.25,2.8,5.5,0x8a94a3,side*4,1.4,D+2.75);registerSolid(wall);}
// Safe exit leads to a clear enclosed corridor; unsafe route is blocked by stored equipment.
for(const x of [-10,10]){
 for(const side of [-1,1]){const wall=mk(room,.2,3,3.1,0x8a94a3,x+side*1.35,1.5,-D-1.55);registerSolid(wall);}
 const strip=mk(room,2.5,.025,3.8,x>0?0x318b59:0xd1a344,x,.02,-D+2.1);
}
// Movable, non-energized stored obstructions. Each object retains a live collider.
const obstruction=new THREE.Group();room.add(obstruction);
const movable=[];
function addObstruction(x,z,w,h,d,c,destX,destZ,name){
 const group=new THREE.Group();group.position.set(x,0,z);obstruction.add(group);
 mk(group,w,h,d,c,0,h/2,0,.8);
 mk(group,w+.015,.09,d+.015,0x584632,0,h-.12,0);
 if(name==='cabinet'){
  mk(group,w*.7,.08,.06,0x303c46,0,h*.7,d/2+.03);
  for(const xx of [-w*.35,w*.35])for(const zz of [-d*.35,d*.35]){
   mk(group,.15,.13,.15,0x222222,xx,.07,zz);
  }
 }
 shadows(group);group.updateWorldMatrix(true,true);
 const collider=new THREE.Box3().setFromObject(group);solidBoxes.push(collider);
 movable.push({group,collider,dest:V(destX,0,destZ),name,moved:false});
}
// Storage bays are outside the emergency escape strip, clear of the existing hazard zones.
for(let i=0;i<3;i++)addObstruction(-10+(i-1)*.96,-D+1.55,.95,1.25,.95,0x886342,-6.2+i*1.15,-D+1.0,'crate');
addObstruction(-10,-D+.63,1.3,2.1,.8,0x65717a,-3.7,-D+2.7,'cabinet');
const blockedLabel=label('BLOCKED EXIT','#a72e27',-10,4.85,-D+.7,3.8);
const clearedLabel=label('ROUTE CLEARED','#23834c',-10,4.85,-D+.7,3.8);clearedLabel.visible=false;
let movingObstacle=null, evacuationStart=null, evacuationEnd=null, evacuationRoute=null;
const remaining=()=>movable.filter(o=>!o.moved).length;
function nearestObstacle(){
 return movable.filter(o=>!o.moved).map(o=>({o,d:Math.hypot(P.position.x-o.group.position.x,P.position.z-o.group.position.z)})).filter(v=>v.d<2.45).sort((a,b)=>a.d-b.d)[0]?.o;
}
function beginMove(o){
 if(evacuationStart===null) evacuationStart=performance.now();
 movingObstacle={o,elapsed:0,duration:o.name==='cabinet'?3.2:2.2,start:o.group.position.clone()};
 anim('idle');
}
function updateObstructions(dt){
 if(movingObstacle){
  const m=movingObstacle;m.elapsed+=dt;
  const u=Math.min(1,m.elapsed/m.duration);
  // Slide visually toward a dedicated storage bay; collisions follow the mesh.
  m.o.group.position.lerpVectors(m.start,m.o.dest,u*u*(3-2*u));
  m.o.group.updateWorldMatrix(true,true);m.o.collider.setFromObject(m.o.group);
  if(u===1){m.o.moved=true;movingObstacle=null;
   if(!remaining()){blockedLabel.visible=false;clearedLabel.visible=true;routeToast("Engeller kaldırıldı — çıkışa ilerle / Route cleared — reach the exit / Passage dégagé — rejoindre la sortie");}
  }
 }
 $('clearance').textContent=`${4-remaining()}/4`;
}
function updateEvacuationTimer(){
 if(s04.active)return;
 const timer=$('evacuationTime'), status=$('evacuationStatus');
 if(evacuationStart===null)return;
 if(evacuationEnd===null && !shocked && P.position.z<=-D-2.4){
  const exit=doors.find(d=>d.emergency&&d.open&&Math.abs(P.position.x-d.x)<1.35-playerRadius);
  if(exit){
   evacuationEnd=performance.now();evacuationRoute=exit.x<0?'wrong':'right';
   routeToast(`Tahliye tamamlandı / Evacuation complete / Évacuation terminée: ${((evacuationEnd-evacuationStart)/1000).toFixed(1)} s`);
  }
 }
 const seconds=((evacuationEnd??performance.now())-evacuationStart)/1000;
 timer.textContent=`${seconds.toFixed(1)} s`;
 timer.style.color=evacuationEnd===null?'#ffd166':'#8ee6ae';
 status.textContent=evacuationEnd!==null?(evacuationRoute==='wrong'?'Tamamlandı · Engelli güzergâh':'Tamamlandı · Alternatif çıkış'):remaining()?'Engeller kaldırılıyor':'Çıkışa ilerle';
}
// Interior camera view: front walls fade only visually, collision remains active.
// Front wall remains opaque unless it obstructs the active camera.
const wallRay=new THREE.Raycaster();

function updateDoors(dt){
  for(const d of doors){
    const previous=d.hinge.rotation.y;
    d.hinge.rotation.y=THREE.MathUtils.damp(previous,d.open?(d.angle??(d.emergency?Math.PI/2:-Math.PI/2)):0,9,dt);
    d.hinge.updateWorldMatrix(true,true);d.collider.setFromObject(d.leaf);
    // A closing leaf must not sweep through a person.
    if(!d.open&&boxOverlapsPlayer(d.collider,P.position.x,P.position.z)){
      d.hinge.rotation.y=previous;d.hinge.updateWorldMatrix(true,true);d.collider.setFromObject(d.leaf);
    }
  }
}
function insideWalkArea(x,z){
 if(s04.active&&z<-D-2.65&&z>=-D-7.5)return Math.abs(x)<W-playerRadius;
 if(z>=-D+playerRadius && z<=D-playerRadius)return true;
 if(z>=D-playerRadius && z<=D+playerRadius)return Math.abs(x)<doorWidth/2-.12-playerRadius;
 if(z>D+playerRadius && z<D+5.5-playerRadius)return Math.abs(x)<4-playerRadius;
 if(z>=D+5.5-playerRadius && z<=D+5.5+playerRadius)return Math.abs(x)<1.5-.12-playerRadius || Math.abs(x)>4+playerRadius;
 if(z>D+5.5+playerRadius && z<=D+15)return Math.abs(x)<W-playerRadius;
 if(z<-D-playerRadius && z>=-D-2.7)return [-10,10].some(cx=>Math.abs(x-cx)<1.35-playerRadius);
 return doors.some(d=>d.emergency && Math.abs(x-d.x)<doorWidth/2-.12-playerRadius && z>=-D-2.7);
}
const base=new THREE.Mesh(new THREE.PlaneGeometry(80,80),M(0x303a42,.95));base.rotation.x=-Math.PI/2;base.position.y=-.08;room.add(base);
// Asphalt aggregate texture with fine mineral flecks, generated locally.
const asphaltCanvas=document.createElement('canvas');asphaltCanvas.width=asphaltCanvas.height=512;
const ac=asphaltCanvas.getContext('2d');const pixels=ac.createImageData(512,512);
for(let i=0;i<pixels.data.length;i+=4){const v=42+Math.floor(skyRandom()*34);pixels.data[i]=v;pixels.data[i+1]=v+1;pixels.data[i+2]=v+2;pixels.data[i+3]=255;}ac.putImageData(pixels,0,0);
for(let i=0;i<18000;i++){const v=45+Math.floor(skyRandom()*70);ac.fillStyle=`rgba(${v},${v},${v},.55)`;ac.fillRect(skyRandom()*512,skyRandom()*512,1+skyRandom()*2,1+skyRandom()*2);}
const asphaltTex=new THREE.CanvasTexture(asphaltCanvas);asphaltTex.colorSpace=THREE.SRGBColorSpace;asphaltTex.wrapS=asphaltTex.wrapT=THREE.RepeatWrapping;asphaltTex.repeat.set(12,8);asphaltTex.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());
const asphalt=new THREE.Mesh(new THREE.PlaneGeometry(44,20),new THREE.MeshStandardMaterial({map:asphaltTex,roughness:.96,emissive:0xffffff,emissiveMap:asphaltTex,emissiveIntensity:.55}));asphalt.rotation.x=-Math.PI/2;asphalt.position.set(0,-.018,D+10);room.add(asphalt);maintainedMaterials.add(asphalt.material);
// Road-edge paint, leaving the entrance and evacuation routes clear.
for(const x of [-19,19])mk(room,.12,.012,18,0xe2e1d8,x,.005,D+10);
for(let x=-16;x<=16;x+=4)mk(room,2,.012,.12,0xe2e1d8,x,.006,D+13);
shadows(room);
function label(t,col,x,y,z,s){const c=document.createElement('canvas');c.width=512;c.height=128;const g=c.getContext('2d');g.fillStyle=col;g.fillRect(0,0,512,128);g.fillStyle='#fff';g.font='bold 54px sans-serif';g.textAlign='center';g.fillText(t,256,82,480);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c)}));sp.position.set(x,y,z);sp.scale.set(s,s/4,1);scene.add(sp);return sp}
label('İSG KURALLARINA UYGUN DEĞİL','#b91c23',-8.2,5.42,-D+.52,7.9);label('İSG KURALLARINA UYGUN','#187346',8.2,5.42,-D+.52,7.9);


// Fire protection comparison — illustrative models, no actual discharge simulation.
const fireStations=[];
function firePlate(parent,lines,w,h,x,y,z,bg='#b91c23'){
 const c=document.createElement('canvas');c.width=768;c.height=384;const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,768,384);ctx.strokeStyle='white';ctx.lineWidth=9;ctx.strokeRect(8,8,752,368);ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';
 lines.forEach((line,i)=>{ctx.font=`bold ${lines.length>3?43:57}px sans-serif`;ctx.fillText(line,384,(i+.5)*384/lines.length,720)});
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}
function fireCylinder(g,r1,r2,h,c,x,y,z){const m=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,24),M(c,.42,.15));m.position.set(x,y,z);g.add(m);return m;}
function extinguisher(g,base,kind){
 const co=kind==='CO₂',red=0xc51d27;const body=new THREE.Group();body.position.y=base;g.add(body);
 fireCylinder(body,.23,.23,.67,red,0,.36,0);
 for(const y of [.035,.695]){const cap=new THREE.Mesh(new THREE.SphereGeometry(.23,24,12),M(red,.42,.15));cap.scale.y=.36;cap.position.y=y;body.add(cap)}
 fireCylinder(body,.075,.10,.12,0xb8b8ad,0,.82,0);
 mk(body,.30,.055,.09,0x272b30,.02,.91,0);mk(body,.24,.05,.09,0x272b30,.02,.99,0);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.055,.012,8,20),M(0xc6c9cb,.3,.7));ring.position.set(.17,.87,.055);body.add(ring);
 const hose=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.05,.87,0),V(-.36,.8,.02),V(-.37,.37,.04),V(-.28,.26,.08)]),24,.026,8,false),M(0x202329,.7));body.add(hose);
 const horn=fireCylinder(body,co?.065:.028,co?.14:.035,co?.29:.17,0x202329,-.30,.24,.08);horn.rotation.z=-.2;
 if(!co){const gauge=fireCylinder(body,.065,.065,.032,0xc3c6c7,.10,.82,.08);gauge.rotation.x=Math.PI/2;const face=new THREE.Mesh(new THREE.CircleGeometry(.053,24),new THREE.MeshBasicMaterial({color:0xffffff}));face.position.set(.10,.82,.099);body.add(face);mk(body,.012,.045,.005,0x168744,.10,.82,.104);}
 firePlate(body,[kind,co?'5 kg':'6 L',co?'CO₂':'SU / WATER'],.31,.29,0,.43,.235,'#f4f1e9').material.color.set(0xffffff);
 // Replace white-on-white label with a high-contrast dark panel.
 const plate=body.children.at(-1);const ctx=plate.material.map.image.getContext('2d');ctx.fillStyle='#f5f5ef';ctx.fillRect(0,0,768,384);ctx.fillStyle='#181818';ctx.textAlign='center';ctx.font='bold 100px sans-serif';ctx.fillText(kind,384,145,690);ctx.font='bold 62px sans-serif';ctx.fillText(co?'5 kg • CO2':'6 L • WATER',384,270,690);plate.material.map.needsUpdate=true;
 return body;
}
// Training stations: scale convention 1 scene unit = 1 m (illustrative).
function fireIdentification(g){
 const c=document.createElement('canvas');c.width=768;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#b91c23';ctx.fillRect(0,0,768,512);ctx.strokeStyle='white';ctx.lineWidth=9;ctx.strokeRect(8,8,752,496);
 ctx.fillStyle='white';ctx.fillRect(334,85,100,145);ctx.beginPath();ctx.ellipse(384,85,50,25,0,0,Math.PI*2);ctx.fill();ctx.fillRect(372,47,24,40);ctx.fillRect(358,35,68,16);ctx.strokeStyle='white';ctx.lineWidth=16;ctx.beginPath();ctx.moveTo(395,58);ctx.quadraticCurveTo(480,65,468,170);ctx.stroke();ctx.fillRect(454,165,28,38);
 ctx.textAlign='center';ctx.font='bold 45px sans-serif';['YANGIN SÖNDÜRÜCÜ','FIRE EXTINGUISHER','EXTINCTEUR'].forEach((t,i)=>ctx.fillText(t,384,300+i*68,710));
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;const sign=new THREE.Mesh(new THREE.PlaneGeometry(1.35,.9),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));sign.position.set(0,2.1,-.115);g.add(sign);
}
function addFireStation(x,z,safe,ry=0){
 const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;room.add(g);
 mk(g,1.5,3.1,.12,0x626e78,0,1.55,-.19);
 // Keep the safe model compact so its mounting point is below 0.90 m.
 const unit=extinguisher(g,safe?.12:1.75,safe?'CO₂':'WATER');
 if(safe){unit.scale.setScalar(.75);mk(g,.48,.065,.52,0x333b43,0,.087,.08);mk(g,.4,.09,.08,0x343d43,0,.72,-.05);fireIdentification(g);firePlate(g,['KONTROL: GEÇERLİ','INSPECTION: CURRENT','CONTRÔLE: VALIDE'],1.22,.38,0,1.28,-.114,'#176542');
 // Floor outline marks an unobstructed access zone; not a mandated dimension.
 for(const side of [-1,1])mk(g,.055,.015,1.8,0xf5d44b,side*.85,.014,.85);mk(g,1.75,.015,.055,0xf5d44b,0,.014,1.75);
 }else{mk(g,.55,.10,.52,0x434a51,0,1.69,.03);mk(g,1.45,.9,.85,0x8c6742,0,.45,.92);mk(g,1.46,.08,.86,0x624b35,0,.78,.92);firePlate(g,['KONTROL: GECİKMİŞ','INSPECTION: OVERDUE','CONTRÔLE: EN RETARD'],1.25,.38,0,1.43,-.114,'#842126');}
 registerSolid(g,true);shadows(g);fireStations.push({x:x+.9*Math.sin(ry),z:z+.9*Math.cos(ry),safe,unit});
}
addFireStation(7.3,-D+.45,true);addFireStation(-5,-D+.45,false);addFireStation(5.0,D-.28,true,Math.PI);
function nearFireStation(){return fireStations.map(f=>({f,d:Math.hypot(P.position.x-f.x,P.position.z-f.z)})).filter(v=>v.d<2.7).sort((a,b)=>a.d-b.d)[0]?.f;}
addEventListener('keydown',e=>{if(e.repeat||e.key.toLowerCase()!=='i'||shocked||movingObstacle||!$('s01Panel').hidden)return;const f=nearFireStation();if(!f)return;
 const panel=$('fireInspection');$('fireTitle').textContent=f.safe?'Uygun uygulama örneği':'Uygunsuz uygulama örneği';$('fireTitle').style.color=f.safe?'#8ee4a7':'#ff9a86';
 $('fireDetails').textContent=f.safe?'CO₂: elektriksel risk için uygunluğu etiketten doğrulanmalı. Erişim açık; işaret görünür; kontrol geçerli (senaryo).\nCO₂: verify label suitability for electrical hazards. Clear access; visible sign; inspection current (scenario).\nCO₂ : vérifier la compatibilité électrique sur l’étiquette. Accès libre ; signal visible ; contrôle valide (scénario).':'Su tipi: enerjili elektrik ekipmanı için uygun değil. Erişim engelli; yüksek montaj; tanıtım işareti yok; kontrol gecikmiş (senaryo).\nOrdinary water: unsuitable for energized equipment. Blocked access; excessive mounting height; no identification sign; overdue inspection (scenario).\nEau ordinaire : inadaptée aux équipements sous tension. Accès obstrué ; montage trop haut ; absence de signal ; contrôle en retard (scénario).';$('fireDetails').textContent=$('fireDetails').textContent.split('\n')[0];panel.hidden=false;
});
$('fireClose').onclick=()=>{$('fireInspection').hidden=true;};
addEventListener('keydown',e=>{if(e.key==='Escape')$('fireInspection').hidden=true;});


// Environmental safety comparison: physical fixtures and illustrative inspection conditions.
const envStations=[], envFans=[];
function envStation(x,z,safe,title,detail){
 envStations.push({x,z,safe,title,detail});
}
for(const side of [-1,1]){
 const safe=side>0, x=side*3.9;
 // Rear-wall ventilation: clean grille vs visibly clogged grille.
 const g=new THREE.Group();g.position.set(x,0,-D+.25);room.add(g);
 mk(g,2.2,1.4,.25,0x53616a,0,4.15,0);
 for(let i=0;i<9;i++)mk(g,1.95,.065,.12,safe?0xa9b5bc:0x82715b,0,3.63+i*.13,.16);
 if(!safe)for(let i=0;i<12;i++)mk(g,.16+(i%3)*.09,.12,.10,0x625343,-.8+(i%6)*.3,3.75+Math.floor(i/6)*.45,.24);
 firePlate(g,safe?['HAVALANDIRMA','VENTILATION','VENTILATION']:['FİLTRE TIKALI','FILTER CLOGGED','FILTRE OBSTRUÉ'],1.8,.48,0,3.2,.15,safe?'#235b69':'#8a3328');
 envStation(x,-D+1.7,safe,'Havalandırma / Ventilation / Ventilation',safe?'Hava akışı açık; filtre bakımı planlı.\nAirflow unobstructed; scheduled filter maintenance.\nDébit libre ; entretien planifié.':'Tıkalı filtre: ısı birikimi ve ekipman arızası riski.\nClogged filter: heat buildup and equipment failure risk.\nFiltre obstrué : risque de surchauffe et de panne.');
 // Suspended luminaires, visible from the cutaway camera.
 for(const z of [-5,4,9]){
  mk(room,.045,.45,.045,0x505b64,side*5.5,5.55,z);
  mk(room,2.5,.15,.55,0x69757e,side*5.5,5.26,z);
  const lamp=mk(room,2.28,.055,.38,safe?0xe8f4ff:0x756b58,side*5.5,5.15,z);
  if(safe||z===9){lamp.material.emissive.set(safe?0xe2efff:0x957047);lamp.material.emissiveIntensity=safe?1.6:.25;}
  if(!safe&&z===4){mk(room,.9,.03,.08,0x292929,side*5.5,5.11,z);}
 }
 envStation(side*5.5,9,safe,'Aydınlatma / Lighting / Éclairage',safe?'Çalışma alanında işlevsel aydınlatma.\nFunctional task lighting; verify illuminance by measurement.\nÉclairage fonctionnel ; vérifier l’éclairement par mesure.':'Arızalı armatürler: etiket ve tehlikeleri görme güçlüğü.\nFailed luminaires: poor visibility of labels and hazards.\nLuminaires défectueux : visibilité réduite.');
 // Wall-mounted environmental indicator (illustrative values, not measurements).
 const meter=new THREE.Group();meter.position.set(side*2.1,0,-D+.27);room.add(meter);
 mk(meter,.95,.64,.16,0x303c45,0,2.1,0);
 firePlate(meter,[safe?'24 °C   45% RH':'39 °C   82% RH','SİM / SIMULATION'],.86,.52,0,2.1,.09,safe?'#195b49':'#7a3426');
 envStation(side*2.1,-D+1.5,safe,'Sıcaklık ve nem / Temperature and humidity / Température et humidité',safe?'Örnek ortam: 24 °C, %45 bağıl nem.\nIllustrative conditions: 24 °C, 45% RH. Check equipment limits.\nConditions simulées : vérifier les limites du matériel.':'Örnek ortam: 39 °C, %82 bağıl nem. Yoğuşma ve ısınma riski değerlendirilmeli.\nIllustrative conditions: 39 °C, 82% RH. Assess condensation and overheating risk.\nConditions simulées : évaluer condensation et surchauffe.');
 // Cable routing comparison, away from main and emergency paths.
 const cg=new THREE.Group();cg.position.set(side*12.5,0,9.5);room.add(cg);
 if(safe){
  // Low floor-standing insulated tray sample: orderly alternative to loose floor cables.
  mk(cg,2.45,.08,1.52,0xb5bdc4,0,.04,0,.88,.08); // small plinth / sample base
  mk(cg,2.05,.12,1.18,0x66727b,0,.82,0,.45,.35); // tray body
  mk(cg,1.74,.08,.84,0x4c565f,0,.92,0,.45,.35);   // tray insert / insulated channel
  for(const dx of [-.82,.82]){mk(cg,.10,.78,1.12,0x7f8b93,dx,.43,0,.55,.28);mk(cg,.28,.08,1.22,0x6a757d,dx,.84,0,.55,.28);} // stand supports
  // terminal/junction boxes at both ends so nothing appears to float in air
  mk(cg,.30,.28,.30,0x606a72,-1.12,1.07,-.08,.45,.22);
  mk(cg,.22,.05,.22,0x3e4750,-1.12,1.24,-.08,.45,.15);
  mk(cg,.32,.28,.30,0x606a72,1.12,1.07,-.08,.45,.22);
  mk(cg,.24,.05,.22,0x3e4750,1.12,1.25,-.08,.45,.15);
  for(const z of [-.18,-.09,0,.09,.18]){const gland=fireCylinder(cg,.022,.022,.05,0x919aa1,-.96,.98,z); gland.rotation.z=Math.PI/2;}
  for(const z of [-.18,-.09,0,.09,.18]){const gland=fireCylinder(cg,.022,.022,.05,0x919aa1,.96,.98,z); gland.rotation.z=Math.PI/2;}
  // neat insulated cable bundle inside tray, terminating into both boxes
  const neatCols=[0x303844,0x3c4f66,0x4a9a53,0xb7903d,0x8c463a];
  neatCols.forEach((col,i)=>{
    const z=-.18+i*.09;
    const run=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.78,.92,z),V(-.25,.92,z+.01),V(.28,.92,z+.01),V(.78,.92,z)]),18,.033,8,false),M(col,.5,.08));cg.add(run);
    const leftRise=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.78,.92,z),V(-.90,.92,z),V(-.96,.97,z*.98),V(-.96,.98,z)]),12,.016,6,false),M(col,.5,.05));cg.add(leftRise);
    const rightRise=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.78,.92,z),V(.90,.92,z),V(.96,.97,z*.98),V(.96,.98,z)]),12,.016,6,false),M(col,.5,.05));cg.add(rightRise);
  });
  firePlate(cg,['İZOLE KABLO TAVASI','INSULATED TRAY'],1.58,.30,0,1.42,.02,'#285c84');
 }else{
  // Poorly managed cables: visibly connected, but dragged across the floor and across the walkway.
  mk(cg,.22,.22,.22,0x6b777f,-1.05,.22,-1.15,.45,.35); // source junction box
  mk(cg,.18,.22,.28,0x4f5860,1.0,.18,1.26,.45,.28);    // temporary load / socket box
  firePlate(cg,['EK KUTUSU','JBOX'],.44,.18,-1.05,.48,-1.02,'#6a7c89','#eef3f5');
  for(const y of [.18,.26,.34]){ const gland=fireCylinder(cg,.028,.028,.05,0x8d989f,-.93,y,-1.05); gland.rotation.z=Math.PI/2; }
  for(const y of [.14,.22]){ const gland=fireCylinder(cg,.026,.026,.05,0x8d989f,.9,y,1.12); gland.rotation.z=Math.PI/2; }
  // crude plugs/connectors near the load end
  const plug1=fireCylinder(cg,.036,.036,.10,0x1d2024,.82,.11,1.00); plug1.rotation.z=Math.PI/2; const boot1=fireCylinder(cg,.026,.036,.05,0xd2873a,.90,.11,1.00); boot1.rotation.z=Math.PI/2;
  const plug2=fireCylinder(cg,.036,.036,.10,0x1d2024,.86,.14,1.18); plug2.rotation.z=Math.PI/2; const boot2=fireCylinder(cg,.026,.036,.05,0x35383d,.94,.14,1.18); boot2.rotation.z=Math.PI/2;
  const bad1=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.93,.11,-1.05),V(-.25,.09,-.72),V(.42,.08,-.18),V(-.05,.07,.36),V(.84,.07,1.00)]),30,.05,8,false),M(0x26282c));cg.add(bad1);
  const bad2=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.93,.17,-1.0),V(-.18,.10,-.28),V(-.62,.08,.26),V(.18,.08,.84),V(.88,.14,1.18)]),30,.045,8,false),M(0x2d2f34));cg.add(bad2);
  const bad3=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.90,.19,-1.14),V(-.52,.11,-.96),V(.15,.08,-.66),V(.62,.07,.25),V(.96,.10,.96)]),26,.032,8,false),M(0xd2873a,.55,.05));cg.add(bad3);
  // Slight cable supports at the source only, showing they started correctly but ended badly.
  mk(cg,.08,.22,.18,0x58646b,-1.2,.20,-1.15,.5,.35); mk(cg,.08,.22,.18,0x58646b,-.78,.20,-1.15,.5,.35);
 }
 registerSolid(cg,true);shadows(cg);
 envStation(side*12.5,9.5,safe,'Kablo düzeni / Cable routing / Cheminement des câbles',safe?'Kablolar izole ayaklı tava içinde, geçiş alanından ayrılmış.\nCables supported in an insulated standing tray, away from walkways.\nCâbles dans un cheminement isolé hors des passages.':'Yerde düzensiz kablolar: takılma ve mekanik hasar riski.\nLoose floor cables: trip and mechanical damage risk.\nCâbles au sol : risque de chute et de détérioration.');
}
// Wall-mounted water line with a failed coupling above the unsafe panel row.
const leak=new THREE.Group();room.add(leak);
const leakX=-16.62, leakZ=5.0;
const pipe=fireCylinder(leak,.115,.115,9,0x697b84,leakX,4.15,4.8);pipe.rotation.x=Math.PI/2;
for(const z of [.8,3.4,6.7,8.8]){mk(leak,.34,.12,.10,0x48545c,-16.8,4.15,z,.5,.6);const clamp=fireCylinder(leak,.145,.145,.09,0x89949a,leakX,4.15,z);clamp.rotation.x=Math.PI/2;}
for(const z of [4.86,5.14]){const joint=fireCylinder(leak,.17,.17,.16,0x677782,leakX,4.15,z);joint.rotation.x=Math.PI/2;}
const waterMat=new THREE.MeshStandardMaterial({color:0x91bbc8,roughness:.15,metalness:.15,transparent:true,opacity:.55,depthWrite:false});
const stream=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(leakX,4.06,leakZ),V(-16.45,3.88,leakZ),V(-16.34,3.4,leakZ+.04),V(-16.32,2.1,leakZ+.13),V(-16.3,.08,leakZ+.22)]),32,.035,8),waterMat);leak.add(stream);
const drops=[];for(let i=0;i<26;i++){const d=new THREE.Mesh(new THREE.SphereGeometry(.027,8,6),waterMat);d.scale.y=2.5;leak.add(d);drops.push(d);}
envStation(-13.9,5.2,false,'Su sızıntısı / Water ingress / Infiltration d’eau','Su sızıntısı pano altına yayılıyor. Alanı güvenli biçimde izole et; yetkili bakım ekibine bildir.\nWater is spreading beneath electrical panels. Keep clear, arrange safe isolation and notify qualified personnel.\nFuite sous les tableaux : rester à distance, faire isoler et signaler.');
function nearEnv(){return envStations.map(s=>({s,d:Math.hypot(P.position.x-s.x,P.position.z-s.z)})).filter(v=>v.d<2.3).sort((a,b)=>a.d-b.d)[0]?.s;}
addEventListener('keydown',e=>{if(e.repeat||e.key.toLowerCase()!=='j'||shocked||movingObstacle||!$('s01Panel').hidden)return;const s=nearEnv();if(!s)return;$('envTitle').textContent=s.title.split(' / ')[0];$('envDetails').textContent=s.detail.split('\n')[0];$('envInspection').hidden=false;});
$('envClose').onclick=()=>{$('envInspection').hidden=true;};addEventListener('keydown',e=>{if(e.key==='Escape')$('envInspection').hidden=true;});

// lights
scene.add(new THREE.HemisphereLight(0x8fa0b5,0x1a1a1a,.4));
const sun=new THREE.DirectionalLight(0xffffff,.8);sun.position.set(4,16,6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-24,right:24,top:19,bottom:-19,far:55});scene.add(sun);
const flick=new THREE.PointLight(0xffd9a0,55,20);flick.position.set(-8,5,0);scene.add(flick);
const cool=new THREE.PointLight(0xe6f2ff,55,20);cool.position.set(8,5,0);scene.add(cool);
const zap=new THREE.PointLight(0x9fd0ff,0,12);scene.add(zap);

// Irregular connected puddle, extending from the wall beneath the panels into the aisle.
const wetOutline=[[-16.95,2.5],[-15.9,2.15],[-14.9,2.7],[-14.1,3.05],[-13.0,3.5],[-12.25,4.25],[-11.8,5.0],[-12.2,5.9],[-13.0,6.5],[-14.1,6.35],[-15.1,7.4],[-16.95,7.8]];
const wetShape=new THREE.Shape();wetOutline.forEach(([x,z],i)=>i?wetShape.lineTo(x,-z):wetShape.moveTo(x,-z));wetShape.closePath();
const wetMat=new THREE.MeshStandardMaterial({color:0x688b96,roughness:.075,metalness:.25,transparent:true,opacity:.48,depthWrite:false,side:THREE.DoubleSide});
const pud=new THREE.Mesh(new THREE.ShapeGeometry(wetShape),wetMat);pud.rotation.x=-Math.PI/2;pud.position.y=.024;scene.add(pud);
const wetMat2=new THREE.MeshStandardMaterial({color:0x88a9b1,roughness:.05,metalness:.22,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});
const pud2=new THREE.Mesh(new THREE.ShapeGeometry(wetShape),wetMat2);pud2.rotation.x=-Math.PI/2;pud2.position.y=.026;scene.add(pud2); pud2.scale.set(.92,1,.88); pud2.position.z+=.15;
// damp wall / runoff staining near the leak source
for(const dz of [-.22,0,.24]){ const stain=new THREE.Mesh(new THREE.PlaneGeometry(.42,1.7),new THREE.MeshBasicMaterial({color:0x6c8a93,transparent:true,opacity:.18,depthWrite:false})); stain.position.set(-16.985,.95,5.05+dz); stain.rotation.y=Math.PI/2; scene.add(stain); }
for(const off of [[-15.95,4.25,.42],[-15.2,4.9,.34],[-14.45,5.55,.28]]){ const streak=new THREE.Mesh(new THREE.PlaneGeometry(off[2],1.0),new THREE.MeshBasicMaterial({color:0x86aab4,transparent:true,opacity:.12,depthWrite:false})); streak.position.set(off[0],.50,off[1]); streak.rotation.x=-Math.PI/2; scene.add(streak);} 
const ripples=[];for(let i=0;i<8;i++){const r=new THREE.Mesh(new THREE.RingGeometry(.93,1,32),new THREE.MeshBasicMaterial({color:0xc7e5ed,transparent:true,opacity:.3,depthWrite:false,side:THREE.DoubleSide}));r.rotation.x=-Math.PI/2;r.position.set(-15.8+(i%4)*.82,.031,4.7+Math.floor(i/4)*.8);scene.add(r);ripples.push(r);}
function inWetArea(x,z){let inside=false;for(let i=0,j=wetOutline.length-1;i<wetOutline.length;j=i++){const [ax,az]=wetOutline[i],[bx,bz]=wetOutline[j];if((az>z)!=(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;}return inside;}
const wetAreaLive=()=>mainsOn&&(!s03.active||(!s03.isolated&&!s03.mopped));
function updateWater(t){const activeLeak=!s03.valveClosed&&!(s03.active&&s03.inspected&&s03.mopped);stream.visible=activeLeak;drops.forEach((d,i)=>{d.visible=activeLeak;if(activeLeak){const f=(t*1.35+i/26)%1;d.position.set(leakX+.32*Math.min(1,f*5)+.045*Math.sin(i*2.4),4.08-4.02*f,leakZ+.22*f+.065*Math.cos(i));}});const wetVisible=!s03.mopped;pud.visible=wetVisible;pud2.visible=wetVisible;ripples.forEach((r,i)=>{r.visible=activeLeak&&wetVisible;const f=(t*.85+i*.17)%1;r.scale.setScalar(.07+f*.46);r.material.opacity=(activeLeak&&wetVisible)?.32*(1-f):0;});}

// ---- set dressing: stainless cabinet rows, cable runs, transformer (switchgear-hall look) ----
const deco=new THREE.Group();scene.add(deco);
const rowCabinets=[];
function cabinet(x,z,ry){
 const g=new THREE.Group(), side=x>0, S=side?0xb5bfc4:0x9fa8ac;
 mk(g,1.15,.18,2.05,0x333c43,0,.09,0,.7,.25);
 mk(g,1.12,2.75,2.04,S,0,1.56,0,.64,.15);
 mk(g,1.18,.12,2.12,0x687680,0,2.98,0,.5,.25);
 for(const [yc,hh] of [[.62,.8],[1.45,.78],[2.31,.86]]){
  mk(g,.065,hh,1.91,0x404a50,.58,yc,0);
  mk(g,.055,hh-.065,1.84,S,.62,yc,0,.54,.17);
  for(const zz of [-.82,.82])mk(g,.07,.10,.09,0x59656d,.665,yc+hh*.31,zz,.4,.5);
  mk(g,.08,.26,.065,0x242c32,.69,yc,.72,.4,.4);
 }
 // Meter and mimic panel with separate indicators; no simulated electrical values.
 mk(g,.055,.42,.75,0x222d34,.68,2.42,-.34,.43,.1);
 const screen=mk(g,.025,.23,.53,0x365a4a,.72,2.45,-.34,.55);screen.material.emissive.set(0x244c38);screen.material.emissiveIntensity=.35;
 for(const [i,c] of [0x3eae6d,0xc73731,0xdbb148].entries())mk(g,.045,.095,.095,c,.72,2.19,-.55+i*.21,.4);
 for(const zz of [-.39,.02,.43]){const dial=new THREE.Mesh(new THREE.CylinderGeometry(.075,.075,.075,18),M(0x232a2e,.46,.3));dial.rotation.z=Math.PI/2;dial.position.set(.71,1.43,zz);g.add(dial);}
 for(let i=0;i<6;i++)mk(g,.025,.035,1.2,0x343e44,.66,.34+i*.065,-.04,.8);
 const plate=firePlate(g,[side?'MCC / MOTOR CONTROL':'LV / DAĞITIM PANOSU',`${side?'MCC':'DB'}-${String(Math.round((z+10)*10)).padStart(3,'0')}`],.98,.25,0,2.82,0,'#344954');plate.rotation.y=Math.PI/2;plate.position.x=.67;
 const c=document.createElement('canvas');c.width=c.height=128;const q=c.getContext('2d');q.fillStyle='#f4cc39';q.beginPath();q.moveTo(64,5);q.lineTo(123,115);q.lineTo(5,115);q.closePath();q.fill();q.lineWidth=5;q.strokeStyle='#161616';q.stroke();q.fillStyle='#161616';q.beginPath();q.moveTo(68,24);q.lineTo(45,68);q.lineTo(63,68);q.lineTo(53,99);q.lineTo(87,52);q.lineTo(68,52);q.closePath();q.fill();const tx=new THREE.CanvasTexture(c);tx.colorSpace=THREE.SRGBColorSpace;
 const warning=new THREE.Mesh(new THREE.PlaneGeometry(.28,.28),new THREE.MeshBasicMaterial({map:tx,transparent:true,toneMapped:false}));warning.rotation.y=Math.PI/2;warning.position.set(.675,1.72,-.52);g.add(warning);
 g.position.set(x,0,z);g.rotation.y=ry;shadows(g);deco.add(g);registerSolid(g);rowCabinets.push(g);
}
const rowsReady=buildRows();
function cable(pts,col,r=.07){const c=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>V(...p))),40,r,8),M(col,.45));c.castShadow=true;deco.add(c)}
// LEFT (wrong): loose cables sprawled across the walkway
cable([[-13,.08,-4],[-11,.08,-2],[-9.5,.08,0],[-10.5,.08,2],[-7,.08,3]],0x222222);
cable([[-13,.08,2],[-11.5,.08,3.5],[-10,.08,6],[-12,.08,8]],0xd9531e);
cable([[-13,.08,-1],[-9,.08,-1.5],[-6,.08,1],[-4,.08,-3]],0x222222);
// transformer on the dividing line
const transformerGate={hinge:null,box:null,open:false,x:0,z:-3.4};
let accessCard=false; let readerLED=null, cardModel=null; let layoutBoard=null;
const transformerReady=buildTransformer();
// Infrastructure realism pass: mats, power routing, grounding, alarms, assembly point and rating plates.
shadows(deco);

// hazards & safe items
const ready=[rowsReady,transformerReady,...[...BAD,...GOOD].map(h=>place(h.model,h.fb,h.x,h.z,h.s,h.ry,h.h))];


const alarmPoints=[], alarmBeacons=[], alarmDetectors=[], equipmentPlates=[];
let alarmOn=false, alarmSoundAt=0;
function matZone(x,z,w=1.05,d=1.9,ok=true){
 const g=new THREE.Group();g.position.set(x,0,z);deco.add(g);
 const body=new THREE.Mesh(new THREE.PlaneGeometry(w,d),M(ok?0x1f252a:0x503d20,.96));body.rotation.x=-Math.PI/2;body.position.y=.018;g.add(body);
 const border=new THREE.Mesh(new THREE.RingGeometry(.01,.51,4),new THREE.MeshBasicMaterial({color:0xf2d549,side:THREE.DoubleSide,toneMapped:false}));
 border.scale.set(w,d,1);border.rotation.x=-Math.PI/2;border.position.y=.019;g.add(border);
 if(!ok){const crack=new THREE.Mesh(new THREE.PlaneGeometry(w*.7,.06),new THREE.MeshBasicMaterial({color:0xa93a2c,toneMapped:false}));crack.rotation.x=-Math.PI/2;crack.position.set(0,.021,0);g.add(crack);} 
}
function conduit(x,y,z,dx,dy,dz,r=.055,c=0x818a91){
 const a=V(x,y,z), b=V(dx,dy,dz); const d=b.clone().sub(a), len=d.length();
 const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,len,14),M(c,.42,.55));
 m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize()); deco.add(m); m.castShadow=true; return m;
}
function routeCable(pts,col=0x282d31,r=.055){const m=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v=>Array.isArray(v)?V(...v):v)),72,r,10,false),M(col,.55)); m.castShadow=true; deco.add(m); return m;}
function equipPlate(parent,lines,w,h,x,y,z,bg='#e8ebee',fg='#1b2430'){
 const c=document.createElement('canvas');c.width=768;c.height=320;const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,768,320);ctx.strokeStyle='#4b5563';ctx.lineWidth=6;ctx.strokeRect(6,6,756,308);ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';
 lines.forEach((t,i)=>{ctx.font=`bold ${i===0?54:42}px sans-serif`;ctx.fillText(t,384,(i+.65)*320/(lines.length+.15),720)});
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace; const mesh=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));
 mesh.position.set(x,y,z); parent.add(mesh); equipmentPlates.push(mesh); return mesh;
}
function addInsulatingMats(){
 for(let z=-8.1; z<=8.1; z+=3.0){ matZone(-15.25,z,1.0,1.75,true); matZone(15.25,z,1.0,1.75,true); }
 // emphasize the damaged open panel with its own mat
 matZone(-15.45,-7.0,1.05,2.0,true);
}
function addEarthingSystem(){
 // Main earth bars on both walls
 for(const side of [-1,1]){
  const x=side*(W-.78);
  mk(deco,.54,.08,.055,0xc9a347,x,.48,-5.6,.45,.55); mk(deco,.54,.08,.055,0xc9a347,x,.48,2.4,.45,.55);
  for(const z of [-5.6,2.4]) for(let i=-2;i<=2;i++){
    const lug=new THREE.Mesh(new THREE.CylinderGeometry(.022,.022,.03,12),M(0xd3d7da,.22,.85)); lug.rotation.z=Math.PI/2; lug.position.set(x,.48,z+i*.1); deco.add(lug);
  }
 }
 // Vertical earth risers
 for(const side of [-1,1]){ routeCable([[side*(W-.88),.06,-9.1],[side*(W-.88),.55,-9.1],[side*(W-.88),.55,9.1],[side*(W-.88),.06,9.1]],0x7ab54b,.04); }
 // Transformer grounding grid + connections
 for(const x of [-1.55,0,1.55]){ conduit(x,.18,-5.15,x,.68,-5.15,.03,0xb58d34); routeCable([[x,.68,-5.15],[x,.72,-5.8],[x,.62,-6.15]],0xbaa34a,.035); }
}
function addPowerRouting(){
 // overhead trays/ducts from transformer to left/right switchgear runs
 mk(deco,1.0,.18,14.5,0x7d8891,-11.7,4.55,0,.45,.6); mk(deco,1.0,.18,14.5,0x7d8891,11.7,4.55,0,.45,.6);
 mk(deco,23.4,.20,.95,0x87939b,0,4.72,-7.15,.45,.62);
 // drops from duct to transformer
 for(const x of [-1.0,0,1.0]){ conduit(x,4.62,-7.15,x,3.78,-6.65,.04,0x8d989f); routeCable([[x,4.58,-7.12],[x,4.15,-7.0],[x,3.55,-6.65]],0x252a2f,.03); }
 // runs from center duct to both switchgear lines
 for(const side of [-1,1]){
   conduit(side*11.7,4.65,-7.15,side*11.7,4.65,8.95,.055,0x7e8a93);
   for(const z of [-8.2,-5.2,-2.2,.8,3.8,6.8]){
     conduit(side*11.7,4.52,z,side*14.95,3.05,z,.04,0x7f8b93);
     for(const dx of [-.07,.0,.07]) routeCable([[side*11.7+dx,4.48,z],[side*13.05+dx,4.15,z],[side*14.7+dx,3.08,z]], dx===0?0x3c4f66:0x2d3136, .02);
   }
 }
 // inter-panel routing visible along both rows
 for(const side of [-1,1]){
   for(const x of [side*15.22]){
     for(const off of [-.12,0,.12]) routeCable([[x,2.92,-8.9+off],[x,2.92,8.9+off]], off===0?0x344c7a:0x252b2f, .018);
   }
 }
}
function addEquipmentRatings(){
 // transformer's main plate
 equipPlate(deco,['TR-01  34.5/0.4 kV','800 kVA   Dyn11   50 Hz','NEUTRAL EARTHED / TN-S'],1.45,.62,0,1.32,-5.56,'#f2f2ef','#16212c');
 // switchboard identifiers and ratings
 const plates=[[-16.12,2.18,-8.0,['DB-A1','400/230 V   50 Hz','630 A   IP42']],[-16.12,2.18,-1.9,['DB-A2','400/230 V   50 Hz','630 A   IP42']],[-16.12,2.18,4.2,['DB-A3','400/230 V   50 Hz','400 A   IP42']],
               [16.12,2.18,-8.0,['MCC-B1','400 V   50 Hz','250 A   IP42']],[16.12,2.18,-1.9,['MCC-B2','400 V   50 Hz','250 A   IP42']],[16.12,2.18,4.2,['MCC-B3','400 V   50 Hz','160 A   IP42']]];
 for(const [x,y,z,lines] of plates){ const p=equipPlate(deco,lines,.92,.38,x,y,z,'#f4f5f7','#1b2430'); p.rotation.y = x<0?Math.PI/2:-Math.PI/2; p.position.x += x<0?.18:-.18; }
}
function addAlarmSystem(){
 function callPoint(x,y,z,rot=0){
  const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=rot;room.add(g);
  mk(g,.25,.27,.045,0x454b50,0,0,.025,.55,.3);
  mk(g,.22,.24,.085,0xc51f28,0,0,.075,.37,.1);
  mk(g,.177,.125,.018,0x303336,0,-.025,.125,.5);
  const press=mk(g,.151,.096,.014,0xe9e9e2,0,-.025,.139,.32);
  const face=firePlate(g,['YANGIN / FIRE','PRESS HERE'],.157,.068,0,.068,.127,'#bd1825');
  const mark=firePlate(g,['→  ●  ←'],.14,.065,0,-.025,.148,'#353a3d');
  for(const xx of [-.088,.088])for(const yy of [-.102,.102]){const screw=fireCylinder(g,.009,.009,.006,0xaeb4b8,xx,yy,.123);screw.rotation.x=Math.PI/2;mk(g,.012,.002,.002,0x45484a,xx,yy,.127);}
  const led=fireCylinder(g,.009,.009,.009,0x7b1616,.075,.073,.127);led.rotation.x=Math.PI/2;led.material.emissive.set(0xff2418);led.material.emissiveIntensity=0;
  const sign=firePlate(g,['YANGIN İHBAR','FIRE ALARM','ALARME INCENDIE'],.52,.29,0,.35,.035,'#b91c23');
  mk(g,.025,1.1,.025,0x828c92,0,.83,.025,.55,.5);
  const beacon=new THREE.PointLight(0xffb000,0,5,2);beacon.position.copy(g.localToWorld(V(0,.3,.3)));scene.add(beacon);
  alarmPoints.push({x,z,box:g,press,mark,led,beacon,active:false,normal:V(Math.sin(rot),0,Math.cos(rot)),center:g.localToWorld(V(0,.035,.13))});
  shadows(g); // Flush wall fixtures: do not add a floor-level collision obstacle.
 }
 function sounder(x,y,z,rot=0){const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=rot;room.add(g);
  mk(g,.37,.25,.095,0xd9dee0,0,0,.05,.45);
  const dome=new THREE.Mesh(new THREE.CylinderGeometry(.10,.125,.14,32),M(0xe7a21c,.28));dome.rotation.x=Math.PI/2;dome.position.set(0,0,.15);g.add(dome);dome.material.emissive.set(0xffae00);dome.material.emissiveIntensity=0;
  maintainedMaterials.add(dome.material);
  for(let i=0;i<6;i++)mk(g,.03,.012,.012,0x34383b,-.14,-.055+i*.022,.105);
  const l=new THREE.PointLight(0xffb000,0,9,2);l.position.copy(g.localToWorld(V(0,0,.45)));scene.add(l);alarmBeacons.push({mesh:dome,light:l});shadows(g);
 }
 function detector(x,z){const g=new THREE.Group();g.position.set(x,5.55,z);room.add(g);fireCylinder(g,.19,.19,.06,0xf5f6f3,0,0,0);fireCylinder(g,.14,.17,.065,0xd2d8da,0,-.055,0);for(let i=0;i<12;i++){const a=i*Math.PI/6;const m=mk(g,.025,.024,.045,0x343c40,.14*Math.cos(a),-.047,.14*Math.sin(a));m.rotation.y=-a;}alarmDetectors.push(g);}
 callPoint(1.65,1.45,D-.23,Math.PI);callPoint(-8.5,1.45,-D+.04,0);callPoint(8.5,1.45,-D+.04,0);
 sounder(1.65,3.0,D-.23,Math.PI);sounder(-10,4.15,-D+.15);sounder(10,4.15,-D+.15);sounder(0,4.8,-D+.15);
 for(const x of [-11,0,11])for(const z of [-8,0,8])detector(x,z);
}
function nearAlarmPoint(){ return alarmPoints.map(a=>({a,d:Math.hypot(P.position.x-a.x,P.position.z-a.z)})).filter(v=>v.d<1.9).sort((a,b)=>a.d-b.d)[0]?.a; }
function toggleAlarm(){
 if(s04.active&&!s04.done&&alarmOn){routeToast("Alarm tahliye boyunca açık kalmalıdır.");return;}
 const a=inspectTarget?.alarm || nearAlarmPoint(); if(!a) return;
 alarmOn=!alarmOn; alarmPoints.forEach(p=>{p.active=alarmOn&&p===a;p.press.position.z=p.active?.131:.139;p.mark.position.z=p.active?.140:.148;p.led.material.emissiveIntensity=p.active?2:0;});
 routeToast(alarmOn?'Yangın alarmı etkin / Fire alarm active / Alarme incendie activée':'Yangın alarmı susturuldu / Fire alarm reset / Alarme réinitialisée');
 if(alarmOn) alarmSoundAt=0;
}
function updateAlarm(dt,t){
 if(alarmOn && t>alarmSoundAt){ alarmSoundAt=t+.9; try{ const ac=new AudioContext(),o=ac.createOscillator(),g=ac.createGain(); o.type='square'; o.frequency.value=880; g.gain.value=.03; o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime+.08);}catch(e){} }
 const flash=alarmOn && Math.sin(t*Math.PI*2)>0;
 alarmBeacons.forEach(b=>{ b.light.intensity=flash?14:0; b.mesh.material.emissiveIntensity=flash?4:0; });
 alarmPoints.forEach(a=>a.beacon.intensity=flash?4:0);
}
function addAssemblyPoint(){
 const g=new THREE.Group(); g.position.set(-9,0,D+10.2); room.add(g);
 for(const x of [-2.3,2.3])mk(g,.10,.012,2.4,0xf5e8b0,x,.009,0);for(const z of [-1.2,1.2])mk(g,4.6,.012,.10,0xf5e8b0,0,.009,z);
 for(const x of [-1.2,0,1.2]){
   const head=new THREE.Mesh(new THREE.CircleGeometry(.12,18),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false})); head.position.set(x,.02,-.4); head.rotation.x=-Math.PI/2; g.add(head);
   const body=new THREE.Mesh(new THREE.PlaneGeometry(.12,.36),new THREE.MeshBasicMaterial({color:0xffffff,toneMapped:false})); body.position.set(x,.02,-.78); body.rotation.x=-Math.PI/2; g.add(body);
 }
 const signPost=mk(g,.08,2.4,.08,0x57626a,-2.05,1.2,.82,.45,.45);
 const sign=firePlate(g,['TOPLANMA ALANI','ASSEMBLY POINT','POINT DE RASSEMBLEMENT'],1.95,.72,-2.05,2.05,.86,'#1f8f50'); sign.rotation.y=0;
}
function enhanceSubstation(){
 addInsulatingMats();
 addEarthingSystem();
 addPowerRouting();
 addEquipmentRatings();
 addAlarmSystem();
 addAssemblyPoint();
}

// arcs
function makeArc(col=0x9fd0ff){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(42),3));const l=new THREE.Line(g,new THREE.LineBasicMaterial({color:col}));l.frustumCulled=false;l.visible=false;scene.add(l);return l}
function setArc(l,a,b,j){const p=l.geometry.attributes.position;for(let i=0;i<14;i++){const t=i/13,e=i&&i<13?j:0;p.setXYZ(i,a.x+(b.x-a.x)*t+(Math.random()-.5)*e,a.y+(b.y-a.y)*t+(Math.random()-.5)*e,a.z+(b.z-a.z)*t+(Math.random()-.5)*e)}p.needsUpdate=true}
const bodyArcs=[makeArc(0x6689b6)], pathArcs=[makeArc(0x7799b5)];
const idle=BAD.filter(h=>h.type==='arc').map(h=>({h,l:makeArc(0xffe9a0)}));

// Entrance PPE preparation station — no external assets required.
const ppeStation = new THREE.Group();ppeStation.position.set(-3.12,0,D+2.65);ppeStation.rotation.y=Math.PI/2;room.add(ppeStation);
const ppeDisplay={};
function ppeEllipsoid(g,x,y,z,rx,ry,rz,color){const m=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),M(color,.68));m.scale.set(rx,ry,rz);m.position.set(x,y,z);g.add(m);return m;}
function ppeHelmet(g,x,y,z,scale=1){const a=new THREE.Group();a.position.set(x,y,z);a.scale.setScalar(scale);g.add(a);const shell=new THREE.Mesh(new THREE.SphereGeometry(1,24,16,0,Math.PI*2,0,Math.PI/2),M(0xf6d13b,.34));shell.scale.set(.23,.19,.27);a.add(shell);ppeEllipsoid(a,0,-.009,.025,.255,.024,.305,0xf6d13b);mk(a,.035,.035,.33,0xe8b92e,0,.158,0);return a;}
function ppeDisplayGlove(g,x,y,z){const a=new THREE.Group();a.position.set(x,y,z);g.add(a);ppeEllipsoid(a,0,0,0,.075,.13,.035,0xd9a44b);for(let i=0;i<4;i++)ppeEllipsoid(a,-.051+i*.034,.127,0,.021,.077,.024,0xd9a44b);ppeEllipsoid(a,.082,.015,0,.028,.07,.031,0xd9a44b);mk(a,.15,.13,.075,0xb97828,0,-.14,0);return a;}
function ppeDisplayBoot(g,x,y,z){const a=new THREE.Group();a.position.set(x,y,z);g.add(a);ppeEllipsoid(a,0,.1,.07,.12,.10,.23,0x252d35);mk(a,.23,.055,.43,0x191d20,0,.035,.07);const cuff=fireCylinder(a,.105,.13,.28,0x303b45,0,.23,-.02);fireCylinder(a,.11,.11,.035,0xd6aa37,0,.35,-.02);return a;}
// Open-front steel cabinet, shelves, and seat; its bounding boxes remain solid.
mk(ppeStation,1.85,2.65,.12,0x4d606a,0,1.325,-.42);
for(const x of [-.88,.88])mk(ppeStation,.10,2.65,.80,0x667783,x,1.325,-.02);
for(const y of [.08,.83,1.60,2.60])mk(ppeStation,1.82,.085,.8,0x89969e,0,y,-.02);
firePlate(ppeStation,['KKD HAZIRLIK','PPE PREPARATION','PRÉPARATION EPI'],1.8,.57,0,2.95,.02,'#175b95');
const dh=new THREE.Group();ppeStation.add(dh);ppeHelmet(dh,0,1.69,.03,1.35);ppeDisplay.helmet=dh;
const dg=new THREE.Group();ppeStation.add(dg);ppeDisplayGlove(dg,-.24,1.13,.03);ppeDisplayGlove(dg,.24,1.13,.03);ppeDisplay.gloves=dg;
const db=new THREE.Group();ppeStation.add(db);ppeDisplayBoot(db,-.24,.13,.03);ppeDisplayBoot(db,.24,.13,.03);ppeDisplay.footwear=db;
registerSolid(ppeStation,true);shadows(ppeStation);
const prepBench=new THREE.Group();prepBench.position.set(3.1,0,D+2.8);room.add(prepBench);mk(prepBench,.65,.12,1.6,0x76614c,0,.55,0);for(const x of [-.24,.24])for(const z of [-.65,.65])mk(prepBench,.08,.49,.08,0x424b50,x,.25,z);registerSolid(prepBench,true);shadows(prepBench);
const prepLight=new THREE.PointLight(0xe6f2ff,28,10);prepLight.position.set(0,4,D+2.5);scene.add(prepLight);
// Exterior annex for PPE storage and rest bench, plus a large service door.
const ppeStore=new THREE.Group();room.add(ppeStore);
function createPPEStore(){
 const z=D+5.5, w=3.0, h=2.9;
 // Existing vestibule already has side walls, floor, PPE cabinet and bench.
 for(const side of [-1,1]){
  const wall=mk(ppeStore,(8-w)/2,3.6,.20,0x98a1aa,side*(8+w)/4,1.8,z);registerSolid(wall);
  mk(ppeStore,.12,h,.22,0x48535e,side*w/2,h/2,z);
 }
 mk(ppeStore,w,.70,.20,0x98a1aa,0,3.25,z);
 const roof=mk(ppeStore,8.35,.16,5.7,0x74808a,0,3.68,D+2.75);roof.material.transparent=true;
 const sign=firePlate(ppeStore,['KKD HAZIRLIK ALANI','PPE PREPARATION / REST AREA','PRÉPARATION EPI'],2.8,.57,0,3.25,z+.12,'#175b95');maintainedMaterials.add(sign.material);
 for(const side of [-1,1]){
  const hinge=new THREE.Group();hinge.position.set(side*(w/2-.10),0,z);room.add(hinge);
  const width=w/2-.12, leaf=mk(hinge,width,h-.12,.12,0x536773,-side*width/2,(h-.12)/2,0,.5,.3);
  mk(hinge,width*.62,.12,.15,0xc5cdd2,-side*width/2,1.1,.08);
  const collider=new THREE.Box3().setFromObject(leaf);solidBoxes.push(collider);
  doors.push({x:0,z,hinge,leaf,collider,open:false,emergency:false,lobby:true,angle:side*Math.PI/2});
 }
 ppeStore.userData.roof=roof;
}
createPPEStore();
// Dummy building shell and outdoor generation plant for context.
function createExteriorFacility(){
 const ext=new THREE.Group(); room.add(ext);
 // Existing workshop walls and pitched roof are the building shell. Add only upper facade above existing front wall.
 const fascia=mk(ext,34.4,2.55,.22,0x6d767e,0,4.725,D+.35,.88,.3);
 ext.userData.fascia=fascia;
 // generation skid/pad to the right outside.
 const gen=new THREE.Group(); gen.position.set(12.8,0,D+9.4); room.add(gen);
 const pad=new THREE.Mesh(new THREE.BoxGeometry(7.5,.18,4.8),M(0x9ea5ab,.9,.08)); pad.position.set(0,.09,0); gen.add(pad);
 // generator housing
 mk(gen,3.2,2.15,1.85,0x53636d,-.65,1.26,0,.45,.35); mk(gen,3.34,.18,1.98,0x424d56,-.65,2.42,0,.5,.45);
 for(let i=0;i<5;i++) mk(gen,.08,.62,1.28,0x2a3136,.45+i*.28,1.2,0,.5,.35);
 mk(gen,.9,.68,.06,0x0f1318,-1.72,1.5,.96,.5,.25); mk(gen,.36,.12,.06,0x0a1218,-1.72,2.0,.96,.5,.25);
 // exhaust and fuel tank
 const ex=fireCylinder(gen,.11,.11,2.0,0x42484e,-2.05,2.0,-.55); ex.rotation.x=Math.PI/2; const ex2=fireCylinder(gen,.09,.09,1.3,0x636d74,-2.05,2.85,-1.2);
 mk(gen,1.8,1.0,1.0,0xc9d1d6,2.15,.58,0,.55,.3); mk(gen,1.6,.08,.82,0xabb6bd,2.15,1.12,0,.55,.3);
 // Generator control cabinet fallback, replaced when the asset is available.
 const genControlFallback=new THREE.Group();gen.add(genControlFallback);
 mk(genControlFallback,1.0,1.55,.72,0xe7ebef,1.35,.78,1.55,.4,.12); mk(genControlFallback,.26,.26,.05,0xc92424,1.35,1.15,1.93,.4,.2); mk(genControlFallback,.22,.22,.05,0x10151a,1.35,1.55,1.93,.4,.2);
 ready.push(installGeneratorControl(gen,genControlFallback));
 firePlate(gen,['GEN-01','STANDBY POWER'],1.1,.34,1.35,.48,1.94,'#dfe6eb','#1a242c');
 // fence and sign
 for(const x of [-3.6,3.6]) mk(gen,.08,1.8,5.2,0x67737b,x,.9,0,.45,.35); for(const z of [-2.6,2.6]) mk(gen,7.2,1.8,.08,0x67737b,0,.9,z,.45,.35);
 const gate=mk(gen,1.65,1.8,.08,0x7b878f,0,.9,2.6,.2,.3); gate.material.transparent=true; gate.material.opacity=.45;
 firePlate(gen,['GENERATOR AREA','YETKİLİ PERSONEL','AUTHORIZED'],1.55,.55,-2.25,1.5,2.62,'#c1b11e','#111');
 // visible conduits/trench from plant into building
 const trench=new THREE.Mesh(new THREE.BoxGeometry(11.4,.08,.6),M(0x6e7478,.98,.2)); trench.rotation.y=Math.PI/2; trench.position.set(0,.04,-5.9); gen.add(trench);
 for(const yoff of [-.09,.09]){ const c1=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,11.0,14),M(0x747f86,.38,.55)); c1.rotation.x=Math.PI/2; c1.position.set(yoff,.26,-5.9); gen.add(c1);} 
 const entryBox=new THREE.Mesh(new THREE.BoxGeometry(.7,.7,.35),M(0x8a959c,.55,.35)); entryBox.position.set(12.8,.62,D+.48); room.add(entryBox);
 // bring the incoming feed down the wall and then route it low, so no conduit appears to float in air
 const feedDrop=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,.86,14),M(0x747f86,.38,.55)); feedDrop.position.set(12.8,.24,D+.18); room.add(feedDrop);
 const insideRun=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,5.8,14),M(0x747f86,.38,.55)); insideRun.rotation.x=Math.PI/2; insideRun.position.set(12.8,.09,D-2.55); room.add(insideRun);
 for(const z of [D-.35,D-2.55,D-4.75]){ const saddle=mk(room,.18,.10,.24,0x68737b,12.8,.11,z,.5,.2); }
 shadows(ext); shadows(gen);
}
createExteriorFacility();
// Visual-only industrial context: no collision or scenario registrations.
function polishIndustrialExterior(){
 const site=new THREE.Group();site.name='Exterior visual context';scene.add(site);
 const palette={wall:0xb5bdc1,trim:0x52636e,roof:0x677984,glass:0x405b6b,road:0x45494d,concrete:0xa2a5a4};
 // Baked daylight on background props keeps the outdoor context visible during electrical isolation.
 const cache=new Map();function mat(c){if(!cache.has(c)){const m=new THREE.MeshBasicMaterial({color:c});cache.set(c,m);maintainedMaterials.add(m);}return cache.get(c);}
 const geo=new THREE.BoxGeometry(1,1,1);
 function box(g,w,h,d,c,x,y,z){const o=new THREE.Mesh(geo,mat(c));o.scale.set(w,h,d);o.position.set(x,y,z);g.add(o);return o;}
 function plane(w,d,c,x,z,y=-.065){const o=new THREE.Mesh(new THREE.PlaneGeometry(w,d),mat(c));o.rotation.x=-Math.PI/2;o.position.set(x,y,z);site.add(o);return o;}
 plane(240,240,0x8b9185,0,0,-.11);
 plane(116,8,palette.road,0,37);plane(8,90,palette.road,-38,0);plane(8,90,palette.road,38,0);plane(116,8,palette.road,0,-38);
 // Rear apron under both evacuation landings and assembly zone; lower than all existing floor meshes.
 plane(38,12,0x737d80,0,-20,-.055);
 for(let x=-52;x<=52;x+=6){box(site,3,.008,.10,0xd9d8c7,x,-.050,37);box(site,3,.008,.10,0xd9d8c7,x,-.050,-38);}
 for(const x of [-38,38])for(let z=-29;z<=29;z+=6)box(site,.10,.008,3,0xd9d8c7,x,-.050,z);
 // Low-poly warehouse shells, roof parapets, loading doors, glazing and HVAC.
 function warehouse(x,z,w,d,h,ry=0){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=ry;site.add(g);
 box(g,w,h,d,palette.wall,0,h/2,0);box(g,w+.5,.30,d+.5,palette.roof,0,h+.15,0);
 box(g,w+.12,.65,d+.12,0x72818a,0,h-.34,0);
 for(const zz of [-d/2-.04,d/2+.04]){box(g,w,.30,.07,palette.trim,0,.25,zz);for(let xx=-w/2+1.4;xx<w/2-1;xx+=3.3){box(g,2.3,1.05,.08,palette.trim,xx,h-1.65,zz);box(g,2.13,.88,.09,palette.glass,xx,h-1.65,zz+Math.sign(zz)*.03);box(g,.055,1.0,.12,0x899aa2,xx,h-1.65,zz+Math.sign(zz)*.06);}}
 for(const xx of [-w/2-.025,w/2+.025])for(let zz=-d/2+1;zz<d/2;zz+=2.2)box(g,.07,h-.8,.055,0x9aa7ae,xx,h/2,zz);
 for(let xx=-w/2+3;xx<w/2-2;xx+=6){box(g,3.5,3.3,.13,0x64727a,xx,1.65,d/2+.10);for(let yy=.3;yy<3.3;yy+=.32)box(g,3.35,.035,.15,0x929da2,xx,yy,d/2+.17);box(g,4,.18,1.7,0x4e5b63,xx,3.65,d/2+.8);}
 for(const xx of [-w*.27,w*.27]){box(g,2.3,.8,1.7,0x87959b,xx,h+.7,0);box(g,1.9,.09,1.3,0x485760,xx,h+1.15,0);}
 }
 warehouse(-54,-7,25,15,7,Math.PI/2);warehouse(54,1,26,17,8,-Math.PI/2);warehouse(-20,-55,29,15,7);warehouse(17,-57,23,17,9);warehouse(-27,55,22,15,6,Math.PI);warehouse(26,55,26,15,7,Math.PI);
 // Perimeter fencing stays beyond every existing walk boundary and generator enclosure.
 function fence(x1,z1,x2,z2){const len=Math.hypot(x2-x1,z2-z1),g=new THREE.Group();g.position.set((x1+x2)/2,0,(z1+z2)/2);g.rotation.y=-Math.atan2(z2-z1,x2-x1);site.add(g);for(let x=-len/2;x<=len/2+.01;x+=2.5)box(g,.11,2.25,.11,0x63737b,x,1.125,0);for(const y of [.15,1.1,2.12])box(g,len,.045,.055,0x839198,0,y,0);const points=[];for(let x=-len/2;x<=len/2;x+=.27){points.push(x,.15,0,x,2.12,0);}const gg=new THREE.BufferGeometry();gg.setAttribute('position',new THREE.Float32BufferAttribute(points,3));g.add(new THREE.LineSegments(gg,new THREE.LineBasicMaterial({color:0x87969b,transparent:true,opacity:.55})));}
 fence(-25,-30,-25,31);fence(25,-30,25,31);fence(-25,-30,25,-30);fence(-25,31,-5,31);fence(5,31,25,31);
 // Distant site poles and muted planted strips.
 for(const x of [-23,23])for(const z of [-25,0,26]){box(site,.15,6,.15,0x687982,x,3,z);box(site,1.1,.15,.35,0x4c606a,x,6,z);box(site,.7,.045,.26,0xd7dedb,x,5.90,z);}
 for(const x of [-29,29])for(let z=-25;z<=25;z+=10){box(site,4,.12,7,0x79836a,x,.015,z);}
}
polishIndustrialExterior();
// Emergency equipment: separate accessible positions beside the main entrance.
function safetyStation(x){const g=new THREE.Group();g.position.set(x,0,D-.24);g.rotation.y=Math.PI;room.add(g);return g;}
const aidStation=safetyStation(3.6), cutoffStation=safetyStation(-3.6);
// Hollow powder-coated cabinet with shelves and a hinged front door.
mk(aidStation,1.12,.94,.045,0xe7ece8,0,1.45,.025,.48,.2);
for(const x of [-.535,.535])mk(aidStation,.05,.94,.36,0xe7ece8,x,1.45,.18,.48,.2);
for(const y of [.995,1.295,1.59,1.905])mk(aidStation,1.07,.035,.36,0xe7ece8,0,y,.18,.48,.2);
const aidDoor=new THREE.Group();aidDoor.position.set(-.55,1.45,.36);aidStation.add(aidDoor);
mk(aidDoor,1.10,.94,.045,0xf3f6f4,.55,0,0,.48,.2);
mk(aidDoor,.32,.10,.025,0x087c48,.55,.04,.035);mk(aidDoor,.10,.32,.025,0x087c48,.55,.04,.035);
mk(aidDoor,.06,.16,.075,0x46534f,1.01,0,.055,.4,.6);
for(const y of [-.32,.32])mk(aidDoor,.075,.12,.07,0x87928e,0,y,.01,.4,.7);
// Detailed, shelf-scale first-aid supplies, built from curved meshes and woven surfaces.
function aidMesh(g,geo,mat,x,y,z){const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);g.add(o);return o;}
const clothCanvas=document.createElement('canvas');clothCanvas.width=clothCanvas.height=128;
const cc=clothCanvas.getContext('2d');cc.fillStyle='#ede9dd';cc.fillRect(0,0,128,128);for(let i=0;i<128;i+=4){cc.fillStyle=i%8?'#d9d5cb':'#faf8ee';cc.fillRect(i,0,1,128);cc.fillRect(0,i,128,1);}
const clothTex=new THREE.CanvasTexture(clothCanvas);clothTex.colorSpace=THREE.SRGBColorSpace;clothTex.wrapS=clothTex.wrapT=THREE.RepeatWrapping;clothTex.repeat.set(3,2);
const clothMat=new THREE.MeshStandardMaterial({map:clothTex,roughness:1});
function aidRoll(x,y,z,r,len,color,tape=false){
 const g=new THREE.Group();g.position.set(x,y,z);aidStation.add(g);
 const mat=tape?M(color,.78):clothMat;
 const outer=aidMesh(g,new THREE.CylinderGeometry(r,r,len,40,1,true),mat,0,0,0);outer.rotation.x=Math.PI/2;
 const inner=aidMesh(g,new THREE.CylinderGeometry(r*.42,r*.42,len,32,1,true),new THREE.MeshStandardMaterial({color:0xa28c6b,side:THREE.DoubleSide,roughness:1}),0,0,0);inner.rotation.x=Math.PI/2;
 for(const sign of [-1,1]){const face=aidMesh(g,new THREE.RingGeometry(r*.42,r,40),new THREE.MeshStandardMaterial({color,roughness:.9,side:THREE.DoubleSide}),0,0,sign*len/2);for(let j=1;j<=6;j++){const t=aidMesh(g,new THREE.TorusGeometry(r*(.42+j*.081),.0008,5,40),M(tape?0xc7bda5:0xd8d3c7,.95),0,0,sign*(len/2+.001));}}
 return g;
}
function aidPouch(x,y,z,w,h,depth,col,name){
 const g=new THREE.Group();g.position.set(x,y,z);aidStation.add(g);
 const body=aidMesh(g,new THREE.SphereGeometry(1,24,12),M(col,.63),0,h/2,0);body.scale.set(w*.48,h*.49,depth*.5);
 for(const sign of [-1,1]){const lip=mk(g,w*.96,.012,depth*.74,col,0,h/2+sign*h*.44,0,.7);}
 const label=firePlate(g,[name],w*.72,h*.36,0,h*.53,depth*.5+.002,'#276958');return g;
}
// Top: sealed sterile dressings and folded gauze in a clear pouch.
for(let i=0;i<3;i++){const p=aidPouch(-.32,1.61,.14+i*.055,.31,.20,.045,0xf0eee5,'STERILE GAUZE');p.rotation.y=-.08;}
for(let i=0;i<2;i++){const p=aidPouch(.03,1.61,.17+i*.085,.27,.23,.06,0xcee3d9,'DRESSING');p.rotation.z=-.10+i*.15;}
aidPouch(.36,1.61,.22,.22,.20,.12,0xa9cadd,'NITRILE');
// Middle: bandage rolls with actual hollow cores and visible concentric layers.
aidRoll(-.39,1.39,.20,.074,.23,0xf3eee1);aidRoll(-.22,1.39,.22,.072,.19,0xf1e9d6);aidRoll(-.05,1.38,.20,.06,.20,0xece9dd);
aidRoll(.13,1.37,.23,.052,.065,0xf2dfb9,true);aidRoll(.25,1.37,.21,.055,.072,0xf2eee3,true);
for(let i=0;i<3;i++)aidPouch(.40,1.315,.15+i*.055,.17,.16,.025,0xd7e7e2,'WIPE');
// Bottom: curved trauma shears, a folded pair of blue gloves, and a triangular bandage.
const shears=new THREE.Group();shears.position.set(-.30,1.05,.24);shears.rotation.z=-.15;aidStation.add(shears);
for(const side of [-1,1]){const loop=aidMesh(shears,new THREE.TorusGeometry(.047,.011,10,32),M(0x254b61,.5),side*.053,0,0);loop.scale.y=1.17;const blade=mk(shears,.025,.19,.009,0xbcc5cb,side*.028,.125,0,.25,.85);blade.rotation.z=side*.14;}
aidMesh(shears,new THREE.SphereGeometry(.014,12,8),M(0x777d82,.3,.8),0,.07,.008);
for(let i=0;i<2;i++){const glove=new THREE.Group();glove.position.set(-.03+i*.08,1.09+i*.015,.19+i*.055);glove.rotation.z=-.28+i*.35;aidStation.add(glove);const palm=aidMesh(glove,new THREE.SphereGeometry(1,20,12),M(0x488dc4,.6),0,0,0);palm.scale.set(.055,.071,.013);for(let j=0;j<4;j++){const f=aidMesh(glove,new THREE.CapsuleGeometry(.013,.048+(j===1?.018:0),4,10),M(0x488dc4,.6),-.041+j*.027,.084,0);f.rotation.z=(1.5-j)*.11;}const thumb=aidMesh(glove,new THREE.CapsuleGeometry(.015,.041,4,10),M(0x488dc4,.6),-.064,.015,0);thumb.rotation.z=.65;mk(glove,.09,.034,.023,0x488dc4,0,-.07,0,.6);}
const tri=new THREE.Shape();tri.moveTo(-.13,0);tri.lineTo(.13,0);tri.lineTo(.09,.19);tri.lineTo(-.13,0);const folded=aidMesh(aidStation,new THREE.ExtrudeGeometry(tri,{depth:.04,bevelEnabled:true,bevelSize:.008,bevelThickness:.005,bevelSegments:2,steps:1}),clothMat,.36,1.025,.19);
// Shelf retention lips and small fasteners give the cabinet physical detail.
for(const y of [1.015,1.315,1.61])mk(aidStation,1.02,.025,.018,0xc3cdc8,0,y,.345,.45,.3);
for(const x of [-.49,.49])for(const y of [1.04,1.86]){const screw=aidMesh(aidStation,new THREE.CylinderGeometry(.013,.013,.008,12),M(0x8b9695,.35,.8),x,y,.054);screw.rotation.x=Math.PI/2;}
let aidOpen=false;
function closeAid(){aidOpen=false;$('aidPanel').hidden=true;if(inspectTarget==='aid')closeInspect();}
function openAid(){aidOpen=true;inspectMode=true;inspectTarget='aid';inspectYaw=0;inspectPitch=.02;inspectDist=1.75;$('inspectOverlay').style.display='block';$('aidPanel').hidden=false;Object.keys(keys).forEach(k=>keys[k]=0);}
firePlate(aidStation,['İLK YARDIM','FIRST AID','PREMIERS SECOURS'],1.36,.62,0,2.28,.06,'#087c48');
mk(cutoffStation,.66,.82,.24,0xd6b932,0,1.42,.13,.5,.2);
const stopButton=fireCylinder(cutoffStation,.17,.17,.11,0xce2029,0,1.45,.32);stopButton.rotation.x=Math.PI/2;
const cutoffStatus=firePlate(cutoffStation,['ENERJİ VAR / ON'],.60,.22,0,1.12,.27,'#235b49');
firePlate(cutoffStation,['ACİL ENERJİ KESME','EMERGENCY POWER OFF','COUPURE D’URGENCE'],1.60,.68,0,2.30,.07,'#a52324');
for(const g of [aidStation,cutoffStation]){shadows(g);registerSolid(g,true);}
function nearSafety(g){if(g===cutoffStation&&s04.active&&s04.response&&Math.hypot(P.position.x-s04.response.position.x,P.position.z-s04.response.position.z)<2.3)return true;return P.position.z<D-.35&&Math.hypot(P.position.x-g.position.x,P.position.z-(D-.65))<2.0;}
// Independent battery luminaires: each exit has an illuminated fitting and path light.
for(const x of [-10,10]){
 for(const z of [-D+.40,-D-1.6]){
  const fixture=mk(room,.9,.20,.22,0xeffff2,x,3.12,z,.5);fixture.material.emissive.set(0xe5fff0);fixture.material.emissiveIntensity=1.8;maintainedMaterials.add(fixture.material);
  const light=new THREE.PointLight(0xd8ffe9,0,7,2);light.position.set(x,2.85,z+.25);scene.add(light);backupLights.push(light);
 }
}
// Independent battery-backed access and maintenance lighting.
const accessDesk=new THREE.Group();accessDesk.position.set(3.15,0,D+1.05);room.add(accessDesk);
// realistic operator / access pedestal
mk(accessDesk,.72,.10,.60,0x606b72,0,.05,0,.5,.38);
mk(accessDesk,.48,1.20,.44,0xdfe4e8,0,.60,0,.35,.10);
mk(accessDesk,.54,.10,.42,0x6f7981,0,1.19,.03,.45,.25);
const topFace=new THREE.Mesh(new THREE.BoxGeometry(.54,.34,.42),M(0x7b8790,.45,.32)); topFace.position.set(0,1.34,.00); topFace.rotation.x=-0.58; accessDesk.add(topFace);
mk(accessDesk,.48,.06,.06,0x5f6870,0,1.49,-.17,.5,.25); // top lip
// screen
mk(accessDesk,.20,.14,.02,0x0c1218,-.10,1.34,.205,.2,.1);
const disp=firePlate(accessDesk,['TR-01','ACCESS'],.18,.12,-.10,1.34,.216,'#182430','#9ce7ff'); maintainedMaterials.add(disp.material);
// RFID reader
mk(accessDesk,.12,.18,.02,0x1e2a33,.11,1.30,.216,.25,.12);
mk(accessDesk,.075,.10,.008,0x0f1317,.11,1.31,.228,.2,.05);
const rf=firePlate(accessDesk,['RFID'],.085,.06,.11,1.365,.229,'#235b82'); maintainedMaterials.add(rf.material);
// indicator lamps
for(const [i,c] of [[0,0xd64c40],[1,0xe6b732],[2,0x2db86f]]){ const l=mk(accessDesk,.045,.045,.018,c,.12+i*.065,1.18,.215,.25,.12); l.material.emissive.setHex(c); l.material.emissiveIntensity=.8; maintainedMaterials.add(l.material);} 
// emergency stop
const estopBase=fireCylinder(accessDesk,.09,.09,.04,0xf1c341,-.15,1.19,.205); estopBase.rotation.x=Math.PI/2; const estop=fireCylinder(accessDesk,.07,.07,.08,0xca1d24,-.15,1.23,.225); estop.rotation.x=Math.PI/2;
// card slot / holder
cardModel=new THREE.Group();accessDesk.add(cardModel); mk(cardModel,.29,.022,.18,0xecf1f4,0,1.02,.17,.35,.05); const cardLabel=firePlate(cardModel,['TR-01','AUTHORIZED'],.24,.145,0,1.033,.184,'#245b82'); cardLabel.rotation.y=Math.PI; maintainedMaterials.add(cardLabel.material);
// enclosure details
for(const x of [-.16,.16]) for(const y of [.32,.92]){ const scr=fireCylinder(accessDesk,.012,.012,.015,0x7e8c96,x,y,.228); scr.rotation.x=Math.PI/2; }
const pedestalConduit=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.54,12),M(0x7a858d,.35,.55)); pedestalConduit.position.set(0,.27,-.28); pedestalConduit.rotation.x=Math.PI/2; accessDesk.add(pedestalConduit);
const issueSign=firePlate(accessDesk,['TR-01 KART İSTASYONU','ACCESS CONTROL','POSTE D’ACCÈS'],1.06,.36,0,1.72,-.04,'#245b82'); issueSign.rotation.y=Math.PI;
shadows(accessDesk);registerSolid(accessDesk,true);
function nearCard(){return P.position.z>D+.35&&Math.hypot(P.position.x-3.15,P.position.z-D-1.05)<1.95;}
function collectCard(){if(accessCard){if(s01.active&&!s01.permit){s01.permit=true;s01Refresh();}return;}accessCard=true;if(s01.active&&!s01.done&&!s01.failed){s01.permit=true;s01Refresh();}cardModel.visible=false; $('accessState').textContent='YETKİ KARTI ALINDI';routeToast('TR-01 yetki kartı ve çalışma belgesi alındı');}
function makeLayoutBoard(){
 const g=new THREE.Group();g.position.set(7.3,1.93,D-.12);g.rotation.y=Math.PI;room.add(g);
 mk(g,3.32,2.05,.09,0x343d44,0,0,0,.8);mk(g,3.24,1.97,.035,0xe7e5dc,0,0,.055,.95);
 const cv=document.createElement('canvas');cv.width=3000;cv.height=1800;const c=cv.getContext('2d');
 const ink='#182630', blue='#18548b', green='#087a42', red='#b02028', gold='#a56b12';
 c.fillStyle='#f4f1e8';c.fillRect(0,0,3000,1800);
 function line(points,col=ink,w=4,dash=[]){c.strokeStyle=col;c.lineWidth=w;c.setLineDash(dash);c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke();c.setLineDash([]);}
 function text(t,x,y,size=28,col=ink,align='left',bold=false){c.fillStyle=col;c.font=`${bold?'bold ':''}${size}px sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y);}
 function rect(x,y,w,h,fill=null,col=ink,lw=3){if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}c.strokeStyle=col;c.lineWidth=lw;c.strokeRect(x,y,w,h);}
 function circle(x,y,r,col=ink){c.strokeStyle=col;c.lineWidth=4;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke();}
 function arrow(points,col=green){line(points,col,7,[20,10]);const [x,y]=points.at(-1),[a,b]=points.at(-2),ang=Math.atan2(y-b,x-a);line([[x-25*Math.cos(ang-.5),y-25*Math.sin(ang-.5)],[x,y],[x-25*Math.cos(ang+.5),y-25*Math.sin(ang+.5)]],col,6);}
 rect(22,22,2956,1756,null,ink,5);text('ELEKTRİK TESİSİ — YERLEŞİM VE BAĞLANTI PLANI',60,64,48,ink,'left',true);text('ELECTRICAL FACILITY / FLOOR PLAN & SINGLE-LINE DIAGRAM',60,115,28,ink);line([[40,150],[2960,150]],ink,4);
 text('01  MİMARİ PLAN / ELECTRICAL FLOOR PLAN',65,195,34,ink,'left',true);text('02  TEK HAT ŞEMASI / SINGLE-LINE',1840,195,34,ink,'left',true);line([[1800,165],[1800,1530]],ink,3);
 // World coordinates mapped to plan: rear exits at top, entrance at bottom.
 const S=37, X=x=>900+x*S, Y=z=>800+z*S;
 function wl(a,b,col=ink,w=9,dash=[]){line([ [X(a[0]),Y(a[1])],[X(b[0]),Y(b[1])] ],col,w,dash);}
 function eq(x,z,w,d,t,col='#dce3e5'){rect(X(x-w/2),Y(z-d/2),w*S,d*S,col,ink,3);text(t,X(x),Y(z),23,ink,'center',true);}
 function door(x,z,w,dir){const ax=X(x-w/2),ay=Y(z),r=w*S;line([[ax,ay],[ax,ay+dir*r]],ink,3);c.strokeStyle=ink;c.lineWidth=2;c.beginPath();c.arc(ax,ay,r,dir<0?-Math.PI/2:0,dir<0?0:Math.PI/2);c.stroke();}
 // double wall lines and actual door openings
 for(const xx of [-17,17]){wl([xx,-13],[xx,13]);wl([xx+Math.sign(xx)*.22,-13],[xx+Math.sign(xx)*.22,13],ink,3);}
 for(const [a,b] of [[-17,-10.9],[-9.1,9.1],[10.9,17]])wl([a,-13],[b,-13]);
 for(const [a,b] of [[-17,-.9],[.9,17]])wl([a,13],[b,13]);
 for(const x of [-10,10]){door(x,-13,1.8,-1);for(const q of [-1.35,1.35])wl([x+q,-13],[x+q,-16.1],ink,4);text('ACİL ÇIKIŞ',X(x),Y(-16.6),22,green,'center',true);}
 door(0,13,1.8,1);for(const x of [-4,4])wl([x,13],[x,18.5]);wl([-4,18.5],[-1.5,18.5]);wl([1.5,18.5],[4,18.5]);door(0,18.5,3,1);
 eq(-3.1,15.7,1,2,'KKD');eq(3.1,15.7,1,2,'BANK');text('GİRİŞ / ENTRY',X(0),Y(19.7),25,ink,'center',true);
 rect(X(-4.3),Y(-10.6),8.6*S,7.2*S,null,ink,3);eq(0,-7,3.8,2.7,'TR-01','#c6d3b9');text('TRAFO',X(0),Y(-4.3),23,ink,'center');eq(7.18,-8.4,4.45,.92,'S01 Q01–03','#e2d7ab');eq(5.8,-5.2,1.25,.68,'GG','#dce6da');eq(-5.8,-3.9,1,.8,'İA','#dce6da');
 for(const side of [-1,1])for(const z of [-8,-5.7,-3.4,-1.1,1.2,3.5,5.8,8.1]){if(side<0&&Math.abs(z+7)<=3)continue;eq(side*15.8,z,1.15,2.05,'', '#c5d0d6');}
 text('DB-A',X(-13.6),Y(0),26,blue,'center',true);text('MCC-B',X(13.6),Y(0),26,blue,'center',true);
 // actual overhead cable routes and drops
 wl([-11.7,-7.15],[11.7,-7.15],blue,7);for(const side of [-1,1]){wl([side*11.7,-8.2],[side*11.7,8.9],blue,6);for(const z of [-8.2,-5.2,-2.2,.8,3.8,6.8])wl([side*11.7,z],[side*14.95,z],blue,4);wl([side*16.1,-9.1],[side*16.1,9.1],gold,4,[10,8]);}
 for(const x of [-11,0,11])for(const z of [-8,0,8]){circle(X(x),Y(z),10,red);text('D',X(x),Y(z),12,red,'center',true);}
 for(const x of [-8.5,8.5]){rect(X(x)-9,Y(-12.8)-9,18,18,red,red);}
 for(const [x,z,t,col] of [[1.65,12.7,'A',red],[3.6,12.4,'+',green],[-3.6,12.4,'K',red],[7.3,-12.55,'F',red],[-5,-12.55,'F',red],[5,12.72,'F',red]]){rect(X(x)-12,Y(z)-12,24,24,col,col);text(t,X(x),Y(z),19,'#fff','center',true);}
 arrow([[X(0),Y(9)],[X(10),Y(9)],[X(10),Y(-15.8)]]);arrow([[X(0),Y(9)],[X(-10),Y(9)],[X(-10),Y(-15.8)]],gold);text('ENGELLİ / BLOCKED',X(-10),Y(-11.2),20,red,'center',true);
 eq(-9,23.2,4.6,2.4,'TOPLANMA','#c5e1cd');eq(12.8,22.4,7.5,4.8,'GEN-01','#dce3e5');
 // dimension lines
 wl([-17,-14.9],[17,-14.9],ink,2);text('34 m',X(0),Y(-15.2),24,ink,'center');wl([-18.2,-13],[-18.2,13],ink,2);text('26 m',X(-19),Y(0),22,ink,'center');
 // single-line diagram: conceptual utility and standby source, not a design for construction
 const cx=2390;function node(x,y,w,h,t,sub=''){rect(x-w/2,y-h/2,w,h,'#e5e9e8',ink,3);text(t,x,y-(sub?15:0),30,ink,'center',true);if(sub)text(sub,x,y+22,23,ink,'center');}
 node(cx,285,480,90,'ŞEBEKE / UTILITY','34.5 kV (scenario)');line([[cx,330],[cx,390]],blue,6);rect(cx-22,390,44,55,null,ink,4);text('Q01',cx+60,418,24,ink);line([[cx,445],[cx,490]],blue,6);circle(cx,520,42);circle(cx,574,42);text('TR-01',cx+75,516,30,ink,'left',true);text('800 kVA · Dyn11',cx+75,557,24);text('34.5 / 0.4 kV',cx+75,590,24);line([[cx,616],[cx,695]],blue,6);
 node(cx,745,400,85,'Q02 / AG KESİCİ','400 V');line([[cx,788],[cx,850]],blue,6);node(cx,900,400,90,'TRANSFER / ATS','Conceptual interlock');node(2770,760,250,90,'GEN-01 / Q03','Standby 400 V');line([[2770,805],[2770,900],[2590,900]],blue,5);line([[cx,945],[cx,1010]],blue,6);line([[1920,1010],[2860,1010]],blue,12);text('400/230 V BUS',cx,985,25,blue,'center',true);
 for(const [x,t,sub] of [[2000,'DB-A','Distribution'],[2390,'MCC-B','Motor control'],[2780,'AUX','Lighting']]){line([[x,1010],[x,1070]],blue,5);rect(x-16,1070,32,46,null,ink,3);line([[x,1116],[x,1165]],blue,5);node(x,1220,230,100,t,sub);}
 line([[1910,1350],[2860,1350]],gold,5,[16,8]);text('PE / KORUMA TOPRAĞI',cx,1380,26,gold,'center',true);for(const x of [2000,2390,2780])line([[x,1270],[x,1350]],gold,4,[10,8]);
 text('BATTERY: alarm / exit signs / maintenance lighting',1850,1450,24,ink);text('Emergency cutoff ≠ verified isolation / LOTO required',1850,1490,24,red);
 line([[40,1540],[2960,1540]],ink,3);text('LEGEND / LEJANT',65,1580,28,ink,'left',true);
 for(const [x,col,t] of [[70,blue,'Cable tray / feeder'],[550,gold,'PE / alternate route'],[1080,green,'Clear escape path'],[1600,red,'Alarm / safety device']]){line([[x,1635],[x+65,1635]],col,7);text(t,x+80,1635,25);}
 text('D: detector   A: alarm call point   F: extinguisher   K: cutoff   +: first aid',65,1690,26);text('TRAINING SCHEMATIC • NOT FOR CONSTRUCTION',65,1740,26,red,'left',true);text('EL-01  |  REV 05 / S01  |  NTS',2900,1740,26,ink,'right',true);
 const tex=new THREE.CanvasTexture(cv);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=Math.min(8,R.capabilities.getMaxAnisotropy());const panel=new THREE.Mesh(new THREE.PlaneGeometry(3.18,1.91),new THREE.MeshBasicMaterial({map:tex,toneMapped:false}));panel.position.z=.08;g.add(panel);maintainedMaterials.add(panel.material);
 layoutBoard={group:g,panel,center:V(7.3,1.93,D-.22)};
}
makeLayoutBoard();
function nearLayoutBoard(){return layoutBoard&&Math.hypot(P.position.x-layoutBoard.center.x,P.position.z-(D-.65))<2.5&&P.position.z<D;}
function maintenanceLighting(){
 for(const [x,y,z] of [[-2.8,4.35,-7],[2.8,4.35,-7],[0,4.2,-2.5],[0,3.1,10],[-3.6,3.1,11.5],[0,3.2,3]]){
  const fixture=mk(room,1.0,.15,.28,0xf5f7ef,x,y,z,.4);fixture.material.emissive.set(0xffffff);fixture.material.emissiveIntensity=1.25;maintainedMaterials.add(fixture.material);
  const l=new THREE.PointLight(0xfff3db,0,12,2);l.position.set(x,y-.25,z);scene.add(l);backupLights.push(l);l.userData.maintenance=true;
 }
}
maintenanceLighting();
const normalLights=new Map(), normalEmission=new Map(), normalSigns=new Map();
function applyLighting(){
 const level=mainsOn?lightLevel:0, dark=level<.01;
 scene.environmentIntensity=1.4*level;
 // Outdoor sky remains visible during electrical shutdown.
 scene.traverse(o=>{
  if(o.isLight&&!backupLights.includes(o)&&o!==zap){if(!normalLights.has(o))normalLights.set(o,o===flick?55:o.intensity);o.intensity=normalLights.get(o)*level;}
  for(const m of (Array.isArray(o.material)?o.material:[o.material])){if(!m||maintainedMaterials.has(m))continue;
   if(m.emissive&&m.emissive.getHex()!==0&&!mats.includes(m)){if(!normalEmission.has(m))normalEmission.set(m,m.emissiveIntensity);m.emissiveIntensity=normalEmission.get(m)*level;}
   if((m.isMeshBasicMaterial||m.isSpriteMaterial)&&m.map&&m.color){if(!normalSigns.has(m))normalSigns.set(m,m.color.clone());m.color.copy(normalSigns.get(m)).multiplyScalar(Math.min(1,level));}
  }
 });
 backupLights.forEach(l=>{
  if(l.userData.panelBattery){
   l.intensity=dark?l.userData.panelBattery:0;
   l.userData.lens.emissiveIntensity=dark?.48:.035;
  }else l.intensity=l.userData.maintenance?(dark?42:4):(dark?24:3);
 });
 const ctx=cutoffStatus.material.map.image.getContext('2d');ctx.fillStyle=mainsOn?'#235b49':'#a52324';ctx.fillRect(0,0,768,384);ctx.fillStyle='white';ctx.font='bold 90px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(mainsOn?'ON / AÇIK':'OFF / KESİLDİ',384,192,720);cutoffStatus.material.map.needsUpdate=true;
 $('powerState').textContent=mainsOn?'ENERJİ VAR':'ENERJİ KESİLDİ';
 $('powerState').style.color=mainsOn?'#9de8ad':'#ffb477';
 const trLive=transformerLiveSources();$('transformerPowerState').textContent=trLive.length?'TR-01: ENERJİ VAR':'TR-01: BESLEME KESİLDİ';$('transformerPowerState').style.color=trLive.length?'#ffb477':'#9de8ad';
 $('lightState').textContent=dark?'BAKIM BATARYASI':Math.round(level*100)+'%';
}
// Emergency latch is independent of the individual isolation switches.
let emergencyLatched=false, emergencyResetPending=false;
function cutPower(){
 if(s04.active&&!s04.done&&emergencyLatched){routeToast("Yangın sırasında enerji geri verilmez.");return;}
 if(emergencyLatched){
  emergencyLatched=false;emergencyResetPending=true;stopButton.position.z=.32;
  routeToast('Acil durdurma kilidi açıldı. Enerji hâlâ kesik — Enerjiyi sıfırla ile ayrı onay verin.');return;
 }
 emergencyLatched=true;emergencyResetPending=false;stopButton.position.z=.275;
 if(s01.active&&!s01.done)s01Emergency();else{mainsOn=false;applyLighting();}
 routeToast('Acil enerji kesildi — EKED ve gerilim yokluğu kontrolü ayrıca gereklidir.');
}
$('aidClose').onclick=closeAid;
$('resetPower').onclick=()=>{
 if(s04.active){routeToast('Yangın sonrası yetkili teknik kontrol gereklidir. S04 için baştan başlatın.');return;}
 if(emergencyLatched)return routeToast('Önce acil enerji kesme düğmesinin yanında K ile kilidi açın.');
 if(!s01GateClosed()||insideTransformerBay())return routeToast('Sıfırlamadan önce trafo alanından çıkın ve kapıyı kapatın.');
 if(s01.active&&!s01.done){
  if(!emergencyResetPending)return routeToast('S01 izolasyonu: ilgili şalt hücrelerini kullanın.');
  if(s01.locks.some(Boolean)||s01.earth||s01.barrier||s01.failed)return routeToast('Enerji verme engellendi: EKED veya koruma tedbirleri mevcut.');
  if((s01.isolated.some(Boolean)||s01.opened.some(Boolean)||s01.entered)&&!(s01.maintenance&&s01.clear&&s01Isolated()))return routeToast('Bakım izolasyonu mevcut. Güvenli alan teslimi tamamlanmalı.');
  if(!window.confirm('Acil durdurma sonrası simülasyon enerjisi yeniden verilsin mi?'))return;
  emergencyResetPending=false;s01.emergency=false;lightLevel=1;s01.verified.fill(false);s01SyncPower();s01Refresh();routeToast('Enerji geri verildi.');return;
 }
 if(mainsOn&&lightLevel>0)return;
 const holdEP=s02.active&&!s02.done&&!s02.isolated;
 const holdWL=s03.active&&!s03.done&&!s03.isolated;
 const held=[holdEP?'EP-01':'',holdWL?'WL-01':''].filter(Boolean);
 if(!window.confirm('Simülasyon enerjisi ve aydınlatma sıfırlansın mı?'+(held.length?' '+held.join(', ')+' güvenlik nedeniyle yerel olarak izole edilecek; görev tamamlanana kadar enerjilendirilmeyecek.':'')))return;
 // Educational selective restoration: isolate unfinished local work circuits BEFORE restoring mains.
 if(holdEP){s02.isolated=true;s02.verified=false;if(!s02.failed)s02.earned.add('isolate');}
 if(holdWL){s03.isolated=true;s03.verified=false;if(!s03.failed)s03.earned.add('isolate');}
 emergencyResetPending=false;s01.emergency=false;stopButton.position.z=.32;mainsOn=true;lightLevel=1;applyLighting();
 if(s02.active)s02Refresh();if(s03.active)s03Refresh();
 routeToast(held.length?'Tesis aydınlatması geri verildi. '+held.join(', ')+' izole durumda.':'Tesis enerjisi ve aydınlatma geri verildi.');
};

function nearPPE(){return P.position.z>D+.55 && Math.hypot(P.position.x+3.12,P.position.z-D-2.65)<2.45;}
function panelDistance(h,x,z){const b=h.contactBox;if(!b)return Infinity;return Math.hypot(x-THREE.MathUtils.clamp(x,b.min.x,b.max.x),z-THREE.MathUtils.clamp(z,b.min.z,b.max.z));}
let inspectMode=false, inspectTarget=null, inspectYaw=0, inspectPitch=.08, inspectDist=1.2, mouseDown=false;
function inspectCenter(){
 if(inspectTarget?.alarm)return inspectTarget.alarm.center.clone();
 if(inspectTarget==='aid')return V(aidStation.position.x,1.45,D-.65);
 if(inspectTarget==='layout')return layoutBoard.center.clone();
 const h=inspectTarget||BAD.find(v=>v.wallPanel);
 const b=h?.inspectBox||h?.contactBox;
 return b?new THREE.Vector3(b.max.x-.12, Math.min(b.min.y+.68,b.max.y-.2), (b.min.z+b.max.z)/2):new THREE.Vector3(-W+.6,1.6,-7);
}
function openInspect(){
 const alarm=nearAlarmPoint();if(alarm){inspectMode=true;inspectTarget={alarm};inspectYaw=0;inspectPitch=0;inspectDist=.85;$('inspectOverlay').style.display='block';Object.keys(keys).forEach(k=>keys[k]=0);return;}
 if(nearLayoutBoard()){inspectMode=true;inspectTarget='layout';inspectYaw=0;inspectPitch=0;inspectDist=2.65;$('inspectOverlay').style.display='block';Object.keys(keys).forEach(k=>keys[k]=0);return;}
 const h=BAD.find(v=>v.wallPanel);
 if(!h||panelDistance(h,P.position.x,P.position.z)>2.2)return routeToast('Panele yaklaş / Approach panel / Approchez du panneau');
 inspectMode=true;inspectTarget=h;inspectYaw=0;inspectPitch=.08;inspectDist=1.85;$('inspectOverlay').style.display='block';Object.keys(keys).forEach(k=>keys[k]=0);
}
function closeInspect(){if(inspectTarget==='aid'){aidOpen=false;$('aidPanel').hidden=true;}P.visible=true;inspectMode=false;inspectTarget=null;$('inspectOverlay').style.display='none';mouseDown=false;}
function panelContact(h){
 if(s02.active){if(s02.cover||!s02Live())return;return shock(h);}
 if(!mainsOn){if(toastT<=0)routeToast("Enerji kesildi (simülasyon) — gerilim yokluğunu doğrula / Supply cut (simulation): verify absence of voltage / Vérifier l’absence de tension");return;}
 shock(h);
}
function nearHazard(){return BAD.map(h=>({h,d:Math.hypot(P.position.x-h.x,P.position.z-h.z)})).filter(v=>v.d<v.h.r+.65).sort((a,b)=>a.d-b.d)[0]?.h;}
// player
const P=new THREE.Group();P.position.set(0,0,D+2.4);scene.add(P);cam.position.set(0,9,18);
let mixer,acts={},cur,mats=[];
// The character's appearance is independent of P, the movement controller.
const PPE = {helmet:false, gloves:false, footwear:false};
const workerParts = {};
const wornPPE={helmet:[],gloves:[],footwear:[]};
let bootMaterials=[], bootOriginal=[];
const s01Wear={clothes:[],shield:[],detector:[[],[]],fabric:[]};
function refreshS01Wear(){
 const a=s01.active,clothes=s01.clothes,shield=s01.shield&&PPE.helmet;
 for(const o of s01Wear.clothes)o.visible=clothes;
 for(const o of s01Wear.shield)o.visible=shield;
 for(const {m,color} of s01Wear.fabric)m.color.copy(clothes?new THREE.Color(0xb38b38):color);
 for(let i=0;i<2;i++)for(const o of s01Wear.detector[i])o.visible=(a&&!s01.failed&&!s01.done&&s01.detector[i]&&!s01.verified[i]&&(i===0||!s01.detector[0]||s01.verified[0]))||(i===1&&s02?.active&&!s02.done&&!s02.failed&&s02.detector&&!s02.cover);
 for(const k of ["clothes","shield"]){const status=$("status-s01-"+k);if(status){status.parentElement.hidden=false;status.textContent=(k==="clothes"?clothes:shield)?"✓":"—";}}
 if(s01.clothesDisplay)s01.clothesDisplay.visible=!s01.clothes;
 if(s01.shieldDisplay)s01.shieldDisplay.visible=!shield;
 const section=$('s01ExtraPPE');if(section)section.hidden=false;
 for(const k of ['clothes','shield']){const b=$('s01-ppe-'+k);if(b){b.textContent=s01[k]?'Çıkar':'Kuşan';b.setAttribute('aria-pressed',String(s01[k]));}}
 $('ppeCount').textContent=(Object.values(PPE).filter(Boolean).length+Number(clothes)+Number(shield))+'/5';
}
function attachS01Wear(bone,pos,headCenter){
 function bind(g,b,list){if(!b)return;scene.add(g);g.updateWorldMatrix(true,true);b.attach(g);g.visible=false;list.push(g);shadows(g);}
 for(const name of ['shirt','overall']){const o=workerParts[name];if(o)for(const m of Array.isArray(o.material)?o.material:[o.material])if(m?.color)s01Wear.fabric.push({m,color:m.color.clone()});}
 // The existing skinned clothing follows the FBX animation; added protective sleeves follow forearm bones.
 for(const side of ['l','r']){const elbow=bone['lowerarm_'+side],hand=bone['hand_'+side];if(!elbow||!hand)continue;const a=pos(elbow),b=pos(hand),d=b.clone().sub(a);if(d.length()<.05)continue;const g=new THREE.Group();const sleeve=new THREE.Mesh(new THREE.CapsuleGeometry(.105,Math.max(.02,d.length()-.13),6,16),M(0xb38b38,.84));sleeve.position.copy(a).lerp(b,.49);sleeve.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());g.add(sleeve);bind(g,elbow,s01Wear.clothes);}
 if(bone.head&&headCenter){const g=new THREE.Group();g.position.copy(headCenter);const visor=new THREE.Mesh(new THREE.CylinderGeometry(.275,.255,.32,32,1,true,-1.0,2.0),new THREE.MeshStandardMaterial({color:0x9ec4c6,transparent:true,opacity:.48,side:THREE.DoubleSide,roughness:.22,depthWrite:false}));visor.position.y=-.145;g.add(visor);const rim=new THREE.Mesh(new THREE.CylinderGeometry(.278,.278,.045,32,1,true,-1.0,2.0),M(0x343b37,.55));rim.position.y=.033;g.add(rim);for(const x of [-.235,.235])mk(g,.052,.085,.085,0x343b37,x,.025,.12);bind(g,bone.head,s01Wear.shield);}
 const hand=bone.hand_r;if(hand){
  const yg=new THREE.Group();yg.position.copy(pos(hand));fireCylinder(yg,.024,.024,.85,0xe3b43c,0,.40,.10);fireCylinder(yg,.034,.034,.18,0x26343a,0,.03,.10);mk(yg,.09,.11,.09,0x536a71,0,.86,.10);bind(yg,hand,s01Wear.detector[0]);
  const ag=new THREE.Group();ag.position.copy(pos(hand));for(const x of [-.045,.045]){mk(ag,.065,.21,.065,0xe2b546,x,.09,.09);fireCylinder(ag,.011,.011,.105,0x657576,x,.245,.09);}mk(ag,.048,.055,.012,0x243638,-.045,.13,.127);bind(ag,hand,s01Wear.detector[1]);
 }
}

function refreshPPE(){
 for(const k of Object.keys(PPE)){
  wornPPE[k].forEach(o=>o.visible=PPE[k]);ppeDisplay[k].visible=!PPE[k];
  const b=$('ppe-'+k);b.textContent=PPE[k]?'Çıkar':'Kuşan';b.setAttribute('aria-pressed',String(PPE[k]));
  $('status-'+k).textContent=PPE[k]?'✓':'—';$('status-'+k).style.color=PPE[k]?'#8ee6ae':'#ffd166';
 }
 bootMaterials.forEach((m,i)=>{m.color.copy(PPE.footwear?new THREE.Color(0x202d38):bootOriginal[i]);m.roughness=PPE.footwear?.43:.86;});
 const count=Object.values(PPE).filter(Boolean).length;$('ppeCount').textContent=count+'/3';
 if(count===3&&!seen.has('ppe')){seen.add('ppe');$('gc').textContent=seen.size;}
 refreshS01Wear();
}
function attachPPE(o){
 o.updateWorldMatrix(true,true);const bone={};o.traverse(b=>{if(b.isBone)bone[b.name.toLowerCase()]=b;});
 const pos=b=>b.getWorldPosition(new THREE.Vector3());
 function attach(group,b,key){scene.add(group);group.updateWorldMatrix(true,true);b.attach(group);group.visible=false;wornPPE[key].push(group);shadows(group);}
 function segment(g,a,b,r,col){const d=b.clone().sub(a);if(d.length()<.001)return;const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,Math.max(.001,d.length()-r),6,12),M(col,.58));m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());g.add(m);}
 let shieldCenter=null;
 if(bone.head){
  const hp=pos(bone.head), cap=workerParts.cap;let center=hp.clone().add(V(0,.12,-.01)), sx=.92;
  if(cap){
   const cb=new THREE.Box3().setFromObject(cap);
   const size=cb.getSize(V(0,0,0));
   if(size.x>.12&&size.x<1&&size.y<.8){
    center=cb.getCenter(V(0,0,0));
    center.y=cb.max.y-.095;
    center.z-=Math.min(.02,size.z*.08);
    sx=THREE.MathUtils.clamp(Math.max(size.x,size.z)/.56,.58,1.08);
   }
  }
  shieldCenter=center.clone();
  const g=new THREE.Group();
  g.position.copy(center).add(V(0,.015,-.005));
  ppeHelmet(g,0,0,0,sx);
  attach(g,bone.head,'helmet');
 }
 for(const side of ['l','r']){
  const hand=bone['hand_'+side], mid=bone['middle_01_'+side], fore=bone['lowerarm_'+side];
  if(hand&&mid){const a=pos(hand),b=pos(mid);const g=new THREE.Group();const span=THREE.MathUtils.clamp(a.distanceTo(b),.065,.16);const r=span*.49;segment(g,a,b,r,0xd9a44b);if(fore){const cuff=a.clone().lerp(pos(fore),.32);segment(g,cuff,a,r*1.12,0xb97828);}
   for(const finger of ['thumb','index','middle','ring','pinky'])for(let i=1;i<=3;i++){const j=bone[`${finger}_0${i}_${side}`];if(!j)continue;const next=bone[`${finger}_0${i+1}_${side}`];const start=pos(j);let end=next?pos(next):start.clone().add(start.clone().sub(pos(bone[`${finger}_0${i-1}_${side}`]||hand)).multiplyScalar(.65));const fg=new THREE.Group();segment(fg,start,end,r*(finger==='thumb'?.40:.32),0xd9a44b);attach(fg,j,'gloves');}
   attach(g,hand,'gloves');
  }
  const foot=bone['foot_'+side],calf=bone['calf_'+side];if(foot&&calf){const a=pos(foot),b=a.clone().lerp(pos(calf),.36);const g=new THREE.Group();segment(g,a,b,.13,0x273642);attach(g,foot,'footwear');}
 }
 attachS01Wear(bone,pos,shieldCenter);
 const boots=workerParts.boots;if(boots){bootMaterials=Array.isArray(boots.material)?boots.material:[boots.material];bootOriginal=bootMaterials.map(m=>m.color.clone());}
}
const fbx = new FBXLoader();
function baseMaterial(mesh){
  const name=mesh.name.toLowerCase();
  const palette={head1:0xc99a78,overall:0x304861,shirt:0x9ba6ac,boots:0x55463b,cap:0x31465d};
  const convert=m=>{
    // These FBX files reference external texture files; use a stable fallback
    // rather than depending on missing texture maps. Restore textured materials
    // when the original texture package is integrated.
    const color=name==='head1' && /17/.test(m?.name||'') ? 0x392e28 : (palette[name]??0x64748b);
    return new THREE.MeshStandardMaterial({color,roughness:.86,metalness:0,side:THREE.DoubleSide});
  };
  mesh.material=Array.isArray(mesh.material)?mesh.material.map(convert):convert(mesh.material);
  for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])mats.push(m);
}
function installWorker(o, fallback=false){
  o.rotation.y=A.workerRy;
  o.scale.setScalar(A.workerScale);
  o.updateMatrixWorld(true);
  const b=new THREE.Box3().setFromObject(o);
  const height=b.max.y-b.min.y;
  if(!fallback && Number.isFinite(height) && height>0){
    o.scale.multiplyScalar(A.workerHeight/height);
    o.updateMatrixWorld(true);
    const fitted=new THREE.Box3().setFromObject(o);
    o.position.y-=fitted.min.y;
  }
  o.traverse(c=>{
    if(!c.isMesh)return;
    const n=c.name.toLowerCase();
    workerParts[n]=c;
    if(!fallback){baseMaterial(c); if(n==='cap'||n==='toolbelt')c.visible=false;}
    else for(const m of Array.isArray(c.material)?c.material:[c.material])if(m&&'emissive' in m)mats.push(m);
  });
  shadows(o);P.add(o);P.userData.workerModel=o;if(!fallback)attachPPE(o);
}
function inPlaceClip(clip,name){
  const out=clip.clone();out.name=name;
  // The movement controller supplies translation. Lock root position tracks
  // to their first sample so animation cannot walk away from the collider.
  for(const tr of out.tracks){
    if(/(^|[./])root\.position$/i.test(tr.name)){
      const v=tr.values;for(let i=3;i<v.length;i+=3){v[i]=v[0];v[i+1]=v[1];v[i+2]=v[2];}
    }
  }
  return out;
}
async function setupWorker(){
  try{
    const o=await fbx.loadAsync(A.worker);
    installWorker(o);
    mixer=new THREE.AnimationMixer(o);
    const clips=await Promise.allSettled([fbx.loadAsync(A.workerIdle),fbx.loadAsync(A.workerWalk)]);
    for(const [i,result] of clips.entries()){
      if(result.status==='fulfilled'&&result.value.animations.length){
        const name=i===0?'idle':'walk';
        acts[name]=mixer.clipAction(inPlaceClip(result.value.animations[0],name));
      }else console.warn('Bubba animation unavailable',i,result);
    }
    cur=acts.idle||acts.walk;cur?.play();
    $('debugLog').textContent+=' | Bubba: '+(acts.idle&&acts.walk?'idle + walk loaded':'animation incomplete');
  }catch(e){
    console.warn('Bubba load failed',e);
    if(!P.children.length)installWorker(fbWorker(),true);
    $('debugLog').textContent+=' | Character fallback: check FBX files';
  }
}
ready.push(setupWorker());
function anim(n){const a=acts[n];if(!a||a===cur)return;a.reset().play();if(cur)cur.crossFadeTo(a,.2,false);cur=a}

// state
const keys={};addEventListener('keydown',e=>keys[e.key.toLowerCase()]=1);addEventListener('keyup',e=>keys[e.key.toLowerCase()]=0);
let shocked=false,fx=0,fxh=null,shocks=0,seen=new Set(),toastT=0;
// Educational incident dossier: data only, no changes to safety or gameplay state.
function renderIncidentResearch(code){
 const host=$('incidentResearch');if(!host)return;host.replaceChildren();
 const add=(parent,tag,value)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=value;parent.appendChild(node);return node;};
 const list=(title,items)=>{add(host,'h3',title);const ul=add(host,'ul');items.forEach(v=>add(ul,'li',v));};
 const trafo=code==='EL-TR-05';
 const profiles={
 'EL-TR-05':['Dolaylı temas','Metal kafeste varsayılan yalıtım arızası ve koruyucu açmanın başarısızlığı.','Koruyucu eşpotansiyel bağlantı, hata koruması ve bakım denetimi araştırılmalıdır.'],
 'EL-01':['Doğrudan temas','Hasarlı yalıtım nedeniyle erişilebilir gerilimli iletken.','Kablo kontrolü, hasarın bildirilmesi ve güvenli izolasyon prosedürleri incelenmelidir.'],
 'EL-02':['Dolaylı temas / iletken ortam','Su birikintisinde varsayılan elektriksel hata.','Sızıntı kaynağı, yalıtım, koruyucu bağlantılar ve hata koruması incelenmelidir.'],
 'EL-03':['Gerilimli bölüme temas riski','Açık pano ve erişilebilir elektriksel bölümler.','Muhafaza, erişim denetimi ve bakım prosedürleri incelenmelidir.']};
 const profile=profiles[code]||['Elektriksel temas','Simüle edilmiş elektrik tehlikesi.','Olay koşulları araştırılmalıdır.'];
 add(host,'h3','TEHLİKE TÜRÜ VE OLASI KÖK NEDENLER');add(host,'p',profile.join(' — '));
 const worn=[['Baret',PPE.helmet],['Yalıtkan eldiven',PPE.gloves],['Yalıtkan çizme',PPE.footwear],['Ark koruyucu giysi',s01.clothes],['Yüz siperi',s01.shield&&PPE.helmet]];
 const missing=worn.filter(x=>!x[1]).map(x=>x[0]);
 const findings=[missing.length?'Kuşanılmamış KKD: '+missing.join(', ')+'. Göreve uygunluk ayrıca değerlendirilmelidir.':'Beş KKD kuşanılmıştır; bu durum enerji izolasyonunun yerini tutmaz.'];
 $('pf').textContent=(5-missing.length)+'/5 donanım kuşanıldı. KKD tek başına elektriksel güvenlik sağlamaz.';
 if(trafo){findings.push('Olay anında enerjili yol: '+transformerLiveSources().join(', '));if(!accessCard)findings.push('Yetki kartı alınmamış.');if(s01.active&&!s01.done){if(!s01.isolated.every(Boolean))findings.push('Tam bakım izolasyonu kaydı yok.');if(!s01.locks.every(Boolean))findings.push('EKED kilitleme kaydı eksik.');if(!s01.verified.every(Boolean))findings.push('AG/YG gerilim yokluğu doğrulaması eksik.');if(!s01.earth)findings.push('Geçici çalışma topraklaması kaydı yok.');if(!s01.barrier)findings.push('Ek alan koruması kaydı yok.');}else findings.push('Serbest gezinme: bakım prosedürü kayıtları değerlendirilmez.');}else if(code==='EL-03'&&s02.active){findings.push('EP-01: '+(s02Live()?'Enerjili':'Enerjisiz')+'; kapak '+(s02.cover?'kapalı':'eksik')+'.');for(const [ok,msg] of [[accessCard,'Yetki kartı alınmamış.'],[s02.barrier,'Alan koruması yok.'],[s02.isolated,'Yerel izolasyon yok.'],[s02.lock,'EKED yok.'],[s02.verified,'Gerilim yokluğu doğrulanmamış.']])if(!ok)findings.push(msg);}else findings.push('Olay sırasında tesis beslemesi açıktı; bu ekipman için ayrı EKED kaydı bulunmuyor.');
 if(code==='EL-02'&&s03.active){findings.pop();for(const [ok,msg] of [[accessCard,'Yetki kartı yok'],[s03.barrier,'Alan koruması yok'],[s03.isolated,'Yerel izolasyon yok'],[s03.lock,'EKED yok'],[s03.verified,'Gerilim yokluğu doğrulanmadı'],[s03.valveClosed,'Su vanası açık']])if(!ok)findings.push(msg);}list('OLAY ANINDA KAYDEDİLEN DURUMLAR',findings);if(code==='EL-02')wetResearch(host);
 const legal=['6331 sayılı Kanun md. 4–5: işveren riskleri önlemeli, öncelikle kaynağında kontrol etmeli; toplu koruma KKD’den önce gelir.','6331 md. 19/2-b: sağlanan KKD’nin doğru kullanımı ve korunması.','KKD Kullanılması Hakkında Yönetmelik md. 5 ve 8: toplu tedbirlerle giderilemeyen risklerde uygun KKD.'];
 if(code==='EL-03')legal.push('EKAT md. 5: erişilebilir aktif bölümlere dokunulmasının önlenmesi. Ders kaynağı: Tacettin Takma, Elektrikli Çalışmalarda İş Sağlığı ve Güvenliği, s. 82.');
 if(trafo)legal.push('EKAT Yönetmeliği md. 59–60: tesis erişimi ve yüksek gerilim çalışmalarında mesleki yetki. Kart, gerçek EKAT yeterliliğinin yerine geçmez.');
 legal.push('EKAT md. 61/a–c: bakımda tüm ilgili kaynakların ayrılması, yeniden beslemenin önlenmesi ve gerilim kontrolü.','EKAT md. 61: çalışma alanının korunması ve uygulanabilir topraklama/kısa devre önlemleri.');list('İLGİLİ MEVZUAT VE ÖNLEMLER',legal);
 add(host,'h3','GERÇEK TEKNİK VERİLER');const stats=add(host,'div');stats.className='researchStats';for(const [value,label] of [['50 V','HSE: vücudun iki noktası arasındaki bu gerilim bile kas-sinir iletişimini bozabilir. Güvenli sınır değildir.'],['5.180','ABD, 2023–2024: işten uzak kalmaya yol açan elektriksel iş yaralanmaları (ESFI / BLS).']]){const tile=add(stats,'div');add(tile,'strong',value);add(tile,'small',label);}
 add(host,'p','Akımın etkisi temas süresi, akım yolu, frekans ve vücut empedansına bağlıdır. Olayda gerçek dokunma gerilimi veya vücut akımı hesaplanmamıştır.');
 if(code==='EL-03')add(host,'p','EP-01 örnek anma gerilimi 400/230 V AC, 50 Hz. Gerçek temas gerilimi veya ark enerjisi hesaplanmamıştır.');
 if(trafo)add(host,'p','TR-01 model anma değerleri: 800 kVA, 34,5/0,4 kV. Bunlar dokunma gerilimi değildir.');
 list('DÜZELTİCİ VE ÖNLEYİCİ FAALİYETLER',[ 'Alanı güvenli şekilde izole edin; kazazedeye enerji güvenli şekilde kesilmeden dokunmayın. Acil durumda 112 ve tesis acil durum prosedürü.','Yetkili ekip tarafından arıza ve koruma sistemi incelensin; risk değerlendirmesi ve çalışma talimatları gözden geçirilsin.','Uygun gerilim sınıfı ve risk değerlendirmesine göre KKD seçilsin.']);
 const details=add(host,'details');add(details,'summary','Kaynaklar ve teknik referanslar');const ul=add(details,'ul');for(const [label,url] of [['EKAT Yönetmeliği — md. 59–61 (Adalet Bakanlığı, derleme)','https://rayp.adalet.gov.tr/resimler/275/dosya/elektrik-kuvvetli-akim-tesisleri-yonetmeligi04-12-202510-37-am.pdf'],['6331 sayılı Kanun — md. 4, 5, 19','https://www.lexpera.com.tr/resmi-gazete/metin/is-sagligi-ve-guvenligi-kanunu-28339-6331'],['KKD Kullanılması Hakkında Yönetmelik','https://www.lexpera.com.tr/mevzuat/yonetmelikler/kisisel-koruyucu-donanimlarin-isyerlerinde-kullanilmasi-hakkinda-yonetmelik'],['HSE — Electrical injuries','https://www.hse.gov.uk/electricity/injuries.htm'],['ESFI — Workplace Electrical Fatalities 2011–2024','https://www.esfi.org/workplace-electrical-fatalities-2011-2024/']]){const a=add(add(ul,'li'),'a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';}
 add(details,'p','Teknik referans aileleri: IEC 60479-1 (akım etkileri), IEC 60903 (eldiven), EN 50365 (baret), EN 50321-1 (ayakkabı), IEC 61482-2 (ark giysisi), IEC 62819 (yüz koruması), IEC 61243 (gerilim dedektörleri), IEC 61230 (geçici topraklama). Baskı ve sınıf uygunluğu ayrıca doğrulanmalıdır.');
 add(host,'p','Eğitim amaçlı değerlendirme; hukuki kusur tespiti veya gerçek kaza incelemesi değildir.').className='researchNote';
 const card=$('card');if(card)card.scrollTop=0;
}
function shock(h){if(shocked)return;if(!mainsOn){routeToast('Simülasyonda enerji kesildi. Gerilim yokluğunu doğrulayın.');return;}$('ppePanel').hidden=true;anim('idle');shocked=true;s01Fault();s02Fault();s03Fault();s04Fault();fx=1.65;fxh=h;shocks++;$('sc').textContent=shocks;
 const n=BAD.indexOf(h), info=[['EL-01','Hasarlı iletkenle temas','Hasarlı kablonun açık iletkenine temas edilmiştir.','Enerjiyi güvenli biçimde izole edin; hasarlı kabloyu yetkili personele bildirin.'],['EL-02','Islak alanda elektriksel temas','Panoların altındaki su birikintisi, örnek senaryoda elektriksel arıza nedeniyle tehlikeli hale gelmiştir.','Alanı güvenli biçimde izole edin. Su sızıntısı ve elektriksel arıza giderilmeden çalışmaya başlamayın.'],['EL-03','Açık elektrik panosuyla temas','Koruyucu kapağı açık olan elektrik panosuna yaklaşma veya temas sonucunda olay meydana gelmiştir.','Yetkisiz teması önleyin. Enerji izolasyonu, EKED ve gerilim yokluğu kontrolü uygulayın.']][n]||['EL-00','Elektriksel olay','Simüle edilmiş temas olayı.','Alanı güvenli hale getirin.'];$('incidentCode').textContent=info[0];$('pt').textContent=info[1];$('pb').textContent=info[2];$('px').textContent=info[3];$('pf').textContent=Object.values(PPE).filter(Boolean).length+'/3 donanım kuşanıldı. KKD tek başına yeterli değildir.';$('incidentNumber').textContent=String(shocks).padStart(2,'0');
 renderIncidentResearch(info[0]);
 // No full-screen flash: localized contact effects only.
 try{const a=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.type='sawtooth';o.frequency.setValueAtTime(140,a.currentTime);o.frequency.exponentialRampToValueAtTime(60,a.currentTime+1);g.gain.value=.065;o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+1)}catch(e){}}
// Dedicated transformer fault sources: training-only contact scenarios.
function shockCustom(code,title,body,advice,source){if(shocked)return;$('ppePanel').hidden=true;anim('idle');shocked=true;s01Fault();s02Fault();s03Fault();s04Fault();fx=1.65;fxh=source;shocks++;$('sc').textContent=shocks;$('incidentCode').textContent=code;$('pt').textContent=title;$('pb').textContent=body;$('px').textContent=advice;const worn=Object.values(PPE).filter(Boolean).length+Number(s01.clothes)+Number(s01.shield&&PPE.helmet);$('pf').textContent=worn+'/5 donanım kuşanıldı. KKD tek başına elektriksel güvenlik sağlamaz.';$('incidentNumber').textContent=String(shocks).padStart(2,'0');renderIncidentResearch(code);Object.keys(keys).forEach(k=>keys[k]=0);try{const a=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.type='triangle';o.frequency.setValueAtTime(130,a.currentTime);o.frequency.exponentialRampToValueAtTime(55,a.currentTime+.9);g.gain.value=.06;o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.9)}catch(e){}routeToast(title);}
// Training assumption: emergency cutoff disconnects all modeled transformer feeds.
// Lighting dimming alone does not disconnect any feed.
// An open breaker interrupts its modeled path, but is not a verified isolation.
function transformerLiveSources(){
 if(!s01.active||s01.done)return mainsOn?['Normal besleme']:[];
 if(s01.emergency)return [];
 const connected=i=>!s01.opened[i]&&!s01.isolated[i];
 const sources=[];
 if(connected(0))sources.push('Q01 YG şebeke');
 if(connected(1)&&connected(2))sources.push('Q02/Q03 alternatif geri besleme');
 return sources;
}
function transformerCageFault(){return transformerLiveSources().length>0;}
let transformerWasInside=false;
function checkTransformerEntry(){
 const inside=insideTransformerBay(),entered=inside&&!transformerWasInside;
 transformerWasInside=inside;
 if(shocked||!inside)return;
 if(transformerCageFault()){shockTransformerCage();return;}
 if(!entered)return;
 if(s01.active&&!s01.done&&!s01.failed){
  if(!s01Ready())s01UnsafeEntry();
  else {s01.entered=true;s01Credit();s01.maintenance=true;s01Refresh();routeToast('Güvenli giriş — yetkili ekibin bakımı tamamlandı. Çıkın ve kapıyı kapatın.');}
 }else if(!PPE.gloves||!PPE.footwear){routeToast('İSG İHLALİ: İzole eldiven veya yalıtkan çizme eksik.');}
}

function shockTransformerCage(){shockCustom('EL-TR-05','Enerjili trafo kafesine temas','Bu eğitim senaryosunda yalıtım arızası ve koruma sisteminin devreyi açmaması nedeniyle metal kafeste tehlikeli dokunma gerilimi oluşmuştur. Elektriksel temas meydana gelmiştir. Enerji yolu: '+transformerLiveSources().join(', ')+'.','Kapıya dokunmayın. Yetkili personel tüm enerji kaynaklarını izole etmeli, EKED uygulamalı ve gerilim yokluğunu doğrulamalıdır. Aydınlatmanın sönmesi tek başına güvenli izolasyon değildir.',{src:[Math.max(-.85,Math.min(.85,P.position.x)),1.15,transformerGate.z],type:'ground'});}
function recoverPlayer(){
 $('pop').style.display='none';s01Close();closeInspect();aidOpen=false;
 for(const id of ['ppePanel','aidPanel','fireInspection','envInspection'])$(id).hidden=true;
 if(movingObstacle){const m=movingObstacle;m.o.group.position.copy(m.start);m.o.group.updateWorldMatrix(true,true);m.o.collider.setFromObject(m.o.group);movingObstacle=null;}
 stopDrag();Object.keys(keys).forEach(k=>keys[k]=0);shocked=false;fx=0;fxh=null;transformerWasInside=false;
 P.position.set(0,0,D+2.4);P.rotation.set(0,0,0);P.visible=true;
 bloom.strength=.3;zap.intensity=0;[...bodyArcs,...pathArcs].forEach(a=>a.visible=false);
 if(mixer){mixer.stopAllAction();mixer.timeScale=1;}cur=null;anim('idle');resetOrbit();orbitTarget.set(0,1,D+2.4-1.5);
 if(s01.active&&s01.failed){s01Open('result');routeToast('S01 başarısız. Sonucu kapatarak gezinebilir veya Baştan başla ile tekrar deneyebilirsiniz.');}
 R.domElement.focus();
}
$('pk').onclick=recoverPlayer;

addEventListener('keydown',e=>{if(!$('s01Panel').hidden)return;if(e.key==='='||e.key==='+')lightLevel=Math.min(1.5,lightLevel+.1);else if(e.key==='-'||e.key==='_')lightLevel=Math.max(0,lightLevel-.1);else if(e.key==='0')lightLevel=0;else return;applyLighting();});
addEventListener('keydown',e=>{if($('s01Panel').hidden&&e.key.toLowerCase()==='b'&&hdriTex&&mainsOn&&lightLevel>.01)scene.background=scene.background===hdriTex?daylightSky:hdriTex});
// Nonfatal exit inspection: independent of electrical incident state.
let exitReportSeen=false;
function openExitReport(){if(shocked||!remaining()||!$('exitReport').hidden)return;exitReportSeen=true;$('exitRemaining').textContent=remaining()+'/4';$('exitReport').hidden=false;Object.keys(keys).forEach(k=>keys[k]=0);anim('idle');}
function closeExitReport(){$('exitReport').hidden=true;Object.keys(keys).forEach(k=>keys[k]=0);}
$('exitClose').onclick=$('exitContinue').onclick=closeExitReport;
window.addEventListener('keydown',e=>{if(!$('exitReport').hidden){e.stopImmediatePropagation();if(e.key==='Escape'){e.preventDefault();closeExitReport();}}},true);
function routeToast(message){const el=$('toast');el.textContent=message.split(' / ')[0];el.style.opacity=1;toastT=4;}
addEventListener('keydown',e=>{
 if(e.repeat||shocked||movingObstacle||!$('s01Panel').hidden)return;
 const k=e.key.toLowerCase();
 if(k==='escape'){ $('aidPanel').hidden=true; if(inspectMode){closeInspect();return;} $('ppePanel').hidden=true;return; }
 if(!$('ppePanel').hidden)return;
 if(k==='z'){inspectMode?closeInspect():openInspect();return;}
 if(inspectMode){if(k==='l'&&inspectTarget?.alarm){toggleAlarm();return;}if(k==='h'&&inspectTarget==='aid')closeAid();return;}
 if(k==='r'){if(nearCard())collectCard();return;}
 if(k==='h'){if(nearSafety(aidStation))openAid();return;}
 if(k==='k'){if(nearSafety(cutoffStation))cutPower();return;}
 if(k==='l'){if(nearAlarmPoint())toggleAlarm();return;}
 if(k==='p'||(k==='e'&&nearPPE())){if(nearPPE()){$('ppePanel').hidden=false;Object.keys(keys).forEach(k=>keys[k]=0);refreshPPE();}return;}
 if(k==='f'){
  const o=nearestObstacle();if(o)beginMove(o);
  return;
 }
 if(k!=='e')return;
 if(nearTransformerGate()){toggleTransformerGate();return;}
 const d=doors.find(d=>Math.hypot(P.position.x-d.x,P.position.z-d.z)<2.8);
 if(d){if(d.x===-10&&remaining()){
   openExitReport();
  }else {d.open=true;if(d.lobby)doors.filter(v=>v.lobby).forEach(v=>v.open=true);if(!d.emergency&&!d.lobby&&!Object.values(PPE).every(Boolean))routeToast('⚠ Eksik KKD / PPE incomplete / EPI incomplets — training demonstration');}
 }else if(Math.hypot(P.position.x+10,P.position.z+D-2)<3.5&&remaining()){
  openExitReport();
 }
});
$('ppeClose').onclick=()=>{$('ppePanel').hidden=true;Object.keys(keys).forEach(k=>keys[k]=0);};
for(const k of Object.keys(PPE))$('ppe-'+k).onclick=()=>{if(!nearPPE())return;if(!s01.active&&!wornPPE[k].length&&!(k==='footwear'&&bootMaterials.length)){routeToast('KKD modeli yüklenemedi.');return;}PPE[k]=!PPE[k];refreshPPE();};
let orbitYaw=0,orbitPitch=Math.atan2(8,11.5),orbitDistance=Math.hypot(8,11.5),orbitDragging=false;
const orbitTarget=V(0,1,D+2.4-1.5);
function resetOrbit(){orbitYaw=0;orbitPitch=Math.atan2(8,11.5);orbitDistance=Math.hypot(8,11.5);}
$('cameraReset').onclick=resetOrbit;
addEventListener('keydown',e=>{if(e.repeat||inspectMode||shocked||!$('ppePanel').hidden||!$('s01Panel').hidden)return;const k=e.key.toLowerCase();if(k==='c')resetOrbit();});
R.domElement.style.touchAction='none';R.domElement.tabIndex=-1;
R.domElement.addEventListener('pointerdown',e=>{if(e.button!==0&&e.button!==2)return;if(inspectMode)mouseDown=true;else orbitDragging=true;R.domElement.setPointerCapture(e.pointerId);});
function stopDrag(){mouseDown=false;orbitDragging=false;}
R.domElement.addEventListener('pointerup',stopDrag);R.domElement.addEventListener('pointercancel',stopDrag);R.domElement.addEventListener('lostpointercapture',stopDrag);
R.domElement.addEventListener('contextmenu',e=>e.preventDefault());
R.domElement.addEventListener('pointermove',e=>{if(inspectMode&&mouseDown){inspectYaw=THREE.MathUtils.clamp(inspectYaw-e.movementX*.01,-.7,.7);inspectPitch=THREE.MathUtils.clamp(inspectPitch+e.movementY*.006,-.15,.35);}else if(orbitDragging&&!inspectMode){orbitYaw-=e.movementX*.008;orbitPitch=THREE.MathUtils.clamp(orbitPitch+e.movementY*.006,.12,1.48);}});
R.domElement.addEventListener('wheel',e=>{if(inspectMode)inspectDist=THREE.MathUtils.clamp(inspectDist+e.deltaY*.0015,.55,3.2);else orbitDistance=THREE.MathUtils.clamp(orbitDistance*Math.exp(e.deltaY*.001),3.5,38);e.preventDefault();},{passive:false});
addEventListener('blur',()=>{stopDrag();Object.keys(keys).forEach(k=>keys[k]=0);});

// Gamepad input adapter: standard PlayStation/Xbox browser mapping.
// Existing action handlers and collision checks remain authoritative.
let padIndex=null,padPrevious=[],padMoveX=0,padMoveZ=0,padRun=false,padMenu=null,padFocus=0;
const padDead=(v)=>Math.abs(v||0)<.18?0:Math.sign(v)*Math.min(1,(Math.abs(v)-.18)/.82);
const padDefault={cross:0,circle:1,square:2,triangle:3,l1:4,r1:5,l2:6,share:8,start:9,up:12,down:13,left:14,right:15};
const padSteps=[['cross','✕ — Kapı / E'],['square','□ — Ekipman / U'],['triangle','△ — KKD / P'],['circle','○ — Kapat'],['l1','L1 — EKED / Y'],['r1','R1 — Kart / R'],['l2','L2 — Hızlı hareket'],['start','START / OPTIONS — Senaryo'],['share','SELECT / SHARE — İnceleme'],['up','Yukarı — Enerji kes'],['down','Aşağı — Kamera sıfırla'],['left','Sol — Uzaklaştır'],['right','Sağ — Yakınlaştır']];
let padMap={...padDefault},padProfile='',padCal=null;
function padRaw(g){const out=Array.from(g.buttons,b=>!!b.pressed||b.value>.55); return out;}
function padSave(){try{localStorage.setItem('bubba.pad.'+padProfile,JSON.stringify(padMap));}catch{}}
function padLoad(g){padProfile=g.id+'|'+g.buttons.length+'|'+g.axes.length;padMap={...padDefault};try{const saved=JSON.parse(localStorage.getItem('bubba.pad.'+padProfile)||'null');if(saved)padMap={...padDefault,...saved};}catch{}}
function padCalText(){const el=$('padCalPrompt');el.textContent=padCal?'Basın ve bırakın: '+padSteps[padCal.step][1]+' ('+(padCal.step+1)+'/'+padSteps.length+')':'Kalibrasyonu başlatın veya mevcut eşlemeyi kullanın.';}
$('padSetup').onclick=()=>{$('padSetupPanel').hidden=false;padCal=null;padCalText();};
$('padCalStart').onclick=()=>{if(padIndex===null){$('padCalPrompt').textContent='Önce gamepad bağlayın ve bir tuşa basın.';return;}padCal={step:0,map:{...padMap},wait:true};padCalText();};
$('padCalSkip').onclick=()=>{if(padCal){padCal.map[padSteps[padCal.step][0]]=-1;padCalAdvance();}};
$('padCalClose').onclick=()=>{padCal=null;$('padSetupPanel').hidden=true;};
$('padCalReset').onclick=()=>{padMap={...padDefault};padSave();padCal=null;padCalText();};
function padCalAdvance(){padCal.step++;if(padCal.step===padSteps.length){padMap=padCal.map;padSave();padCal=null;$('padCalPrompt').textContent='Eşleme kaydedildi. Kapat ve oyuna dön.';}else{padCal.wait=true;padCalText();}}
function padKey(key){$('gamepadStatus').textContent='GAMEPAD: '+key.toUpperCase();window.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));window.dispatchEvent(new KeyboardEvent('keyup',{key,bubbles:true}));}
function padVisibleMenu(){if($('pop').style.display==='flex')return $('pop');for(const id of ['s04Panel','s03Panel','s02Panel','exitReport','s01Panel','ppePanel','aidPanel','fireInspection','envInspection'])if(!$(id).hidden)return $(id);return null;}
function padZoom(dir,dt){if(inspectMode)inspectDist=THREE.MathUtils.clamp(inspectDist+dir*dt*1.4,.55,3.2);else orbitDistance=THREE.MathUtils.clamp(orbitDistance*Math.exp(dir*dt*.9),3.5,38);}
function pollGamepad(dt){
 padMoveX=padMoveZ=0;padRun=false;
 let pads=[];try{pads=Array.from(navigator.getGamepads?.()||[]).filter(g=>g&&g.connected);}catch{}
 const g=pads.find(g=>g.index===padIndex)||pads[0];
 if(!g||!document.hasFocus()||document.hidden){if(!g){padIndex=null;padPrevious=[];$('gamepadStatus').textContent='GAMEPAD: BAĞLI DEĞİL';}else padPrevious=padRaw(g);return;}
 const pressed=padRaw(g);
 if(padIndex!==g.index){padIndex=g.index;padLoad(g);padPrevious=pressed.slice();$('gamepadStatus').textContent='GAMEPAD: '+(g.mapping==='standard'?'BAĞLI':'BAĞLI · EŞLEMEYİ KONTROL EDİN');}
 const previous=padPrevious;padPrevious=pressed;
 const rawHit=i=>!!pressed[i]&&!previous[i];
 const hit=name=>rawHit(padMap[name]);
 $('padRaw').textContent=g.id+' | '+g.mapping+' | '+g.buttons.length+' tuş | Basılı: '+pressed.flatMap((v,i)=>v?[i]:[]).join(', ');
 if(!$('padSetupPanel').hidden){if(padCal){if(padCal.wait){if(!pressed.some(Boolean))padCal.wait=false;}else{const idx=pressed.findIndex((v,i)=>v&&rawHit(i));if(idx>=0){const name=padSteps[padCal.step][0];for(const k of Object.keys(padCal.map))if(k!==name&&padCal.map[k]===idx)padCal.map[k]=-1;padCal.map[name]=idx;padCalAdvance();}}}return;}
 const menu=padVisibleMenu();
 if(menu){
  const buttons=Array.from(menu.querySelectorAll('button:not(:disabled)')).filter(b=>b.getClientRects().length);
  if(menu!==padMenu){padMenu=menu;padFocus=0;}
  if(buttons.length){if(hit('up')||hit('left'))padFocus=(padFocus+buttons.length-1)%buttons.length;if(hit('down')||hit('right'))padFocus=(padFocus+1)%buttons.length;padFocus=Math.min(padFocus,buttons.length-1);if(document.activeElement!==buttons[padFocus])buttons[padFocus].focus({preventScroll:true});if(hit('cross')){buttons[padFocus].click();return;}}
  if(hit('circle')){const close=menu.querySelector('#s04Close,#s03Close,#s02Close,#exitClose,#s01Close,#ppeClose,#aidClose,#fireClose,#envClose');if(close)close.click();else if(menu.id==='pop')$('pk').click();}
  if(inspectMode&&!shocked){inspectYaw=THREE.MathUtils.clamp(inspectYaw-padDead(g.axes[2])*dt*1.5,-.7,.7);inspectPitch=THREE.MathUtils.clamp(inspectPitch+padDead(g.axes[3])*dt*.9,-.15,.35);}
  return;
 }
 padMenu=null;
 if(shocked)return;
 if(hit('start')&&!inspectMode&&!movingObstacle){$(s04.active?'s04Start':s03.active?'s03Start':s02.active?'s02Start':'s01Start').click();return;}
 if(hit('circle')){padKey('Escape');return;}
 if(hit('cross'))padKey('e');if(hit('square'))padKey(s04.active&&!s04.done?(s04.burning?'f':s04.spray?'f':nearestObstacle()?'f':nearAlarmPoint()&&!alarmOn?'l':nearFireStation()&&!s04.carried?'u':s04.carried?'f':'u'):s03.active&&s03Near()==='valve'?'u':s03.active&&!s03.done&&s03Near()==='wet'&&s03.verified&&s03.valveClosed&&!s03.mopped?'f':nearestObstacle()?'f':'u');if(hit('triangle'))padKey('p');if(hit('l1'))padKey('y');if(hit('r1'))padKey('r');
 if(hit('share'))padKey('z');if(hit('up'))padKey('k');if(hit('down'))padKey('c');
 if(padVisibleMenu()||shocked)return;
 if(pressed[padMap.left])padZoom(1,dt);if(pressed[padMap.right])padZoom(-1,dt);
 const rx=padDead(g.axes[2]),ry=padDead(g.axes[3]);
 if(inspectMode){inspectYaw=THREE.MathUtils.clamp(inspectYaw-rx*dt*1.5,-.7,.7);inspectPitch=THREE.MathUtils.clamp(inspectPitch+ry*dt*.9,-.15,.35);return;}
 orbitYaw-=rx*dt*2;orbitPitch=THREE.MathUtils.clamp(orbitPitch+ry*dt*1.3,.12,1.48);
 padMoveX=padDead(g.axes[0]);padMoveZ=padDead(g.axes[1]);padRun=!!pressed[padMap.l2];
}

// Screen-relative movement, shared by keyboard and gamepad. Use the actual
// rendered camera heading so orbit smoothing cannot desynchronise controls.
const walkCameraForward=V(0,0,-1);
function cameraRelativeMove(x,z){
 cam.getWorldDirection(walkCameraForward);
 const n=Math.hypot(walkCameraForward.x,walkCameraForward.z);
 const fx=n>1e-6?walkCameraForward.x/n:-Math.sin(orbitYaw);
 const fz=n>1e-6?walkCameraForward.z/n:-Math.cos(orbitYaw);
 return {x:-fz*x-fx*z,z:fx*x-fz*z};
}
const clock=new THREE.Clock();
function loop(){const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;
 pollGamepad(dt);
 if(mixer&&!(s04.active&&(s04.roll>0||s04.death)))mixer.update(dt);updateDoors(dt);updateObstructions(dt);updateTransformerGate(dt);updateAlarm(dt,t);
 updateWater(t);s01Tick();s02Tick();s03Tick();s04Tick(dt,t);
 const nearby=!shocked&&doors.find(d=>Math.hypot(P.position.x-d.x,P.position.z-d.z)<2.8);
 const obstacle=!shocked&&nearestObstacle();
 if(!s04.active&&obstacle&&!exitReportSeen&&!movingObstacle&&!inspectMode&&!padVisibleMenu()&&$('padSetupPanel').hidden)openExitReport();
 const fireNearby=!shocked&&nearFireStation(); const envNearby=!shocked&&nearEnv();
 $('doorHint').textContent=shocked?'':inspectMode?'Z / Esc — Yakın incelemeyi kapat':movingObstacle?'Engel taşınıyor':s04Hint()||s03Hint()||s02Hint()||s01Hint()|| (nearTransformerGate()?(transformerGate.open?'E — Kapıyı kapat':transformerCageFault()?'TEHLİKE — Enerjili kafese dokunmayın (E)':'E — Kart okut'):nearCard()&&!accessCard?'R — Yetki kartını al':nearSafety(aidStation)?'H — Dolabı aç':nearSafety(cutoffStation)?(emergencyLatched?'K — Acil durdurma kilidini aç':emergencyResetPending?'Enerjiyi sıfırla — ayrı onay':'K — Acil enerji kesme'):nearAlarmPoint()?'L — Yangın alarmı · Z — İncele':nearLayoutBoard()?'Z — Tesis planını incele':nearPPE()?'E / P — KKD dolabı':(BAD.find(h=>h.wallPanel)&&panelDistance(BAD.find(h=>h.wallPanel),P.position.x,P.position.z)<2.3)?'Z — Panele yakından bak':nearHazard()?'⚠ Elektrik tehlikesi':obstacle?'F / □ — Engeli taşı · E — Rapor':nearby&&!nearby.open?(nearby.x===-10&&remaining()?'⚠ '+remaining()+' — Çıkış engellenmiş':'E — Kapıyı aç'):fireNearby?'I — Yangın söndürücüyü incele':envNearby?'J — Ortamı incele':P.position.z>D+.45?'Ana giriş':P.position.z<-D-.45?'Çıkış koridoru':'');

 flick.intensity=(mainsOn?lightLevel:0)*(Math.random()>.93?10:55);
 idle.forEach(({h,l})=>{l.visible=mainsOn&&(!h.wallPanel||!s02.active||(!s02.cover&&s02Live()))&&Math.random()>(h===BAD[0]?.995:.75);if(l.visible){const s=V(...h.src),span=h===BAD[0]?.12:.9;setArc(l,s,s.clone().add(V((Math.random()-.5)*span,(Math.random()-.5)*span,(Math.random()-.5)*span)),h===BAD[0]?.012:.15)}});
 if(!shocked){
  const kx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0),kz=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0),keyboardMove=kx||kz,dx=keyboardMove?kx:padMoveX,dz=keyboardMove?kz:padMoveZ,mv=dx||dz;
  let moved=false;
  if(!(s04.active&&(s04.failed||s04.roll>0))&&$('s04Panel').hidden&&$('s03Panel').hidden&&$('s02Panel').hidden&&$('exitReport').hidden&&$('padSetupPanel').hidden&&!inspectMode&&mv&&!movingObstacle&&$('ppePanel').hidden&&$('aidPanel').hidden&&$('s01Panel').hidden){const l=Math.hypot(dx,dz),speed=(keyboardMove?5:5*Math.min(1,l)*(padRun?1.4:1))*(s04.active&&s04.exposure>=S04_DEMO.breath?.52:1),world=cameraRelativeMove(dx/l,dz/l),sx=world.x*speed*dt,sz=world.z*speed*dt;P.rotation.y=Math.atan2(world.x,world.z);
   const panel=BAD.find(h=>h.wallPanel), before=panelDistance(panel,P.position.x,P.position.z), after=panelDistance(panel,P.position.x+sx,P.position.z+sz);
   if(after<playerRadius+.04 && after<before-0.0001)panelContact(panel);
   else moved=movePlayer(sx,sz);
  }
  if(!shocked&&!inspectMode)checkTransformerEntry();
  if(!shocked&&mainsOn&&!inspectMode){
   const wire=BAD[0],wet=BAD[1],dx=P.position.x-wire.src[0],dz=P.position.z-wire.src[2];
   // Match the exposed floor-level conductor tip.
   if(Math.hypot(dx,dz)<playerRadius+.025)shock(wire);
   else if(wetAreaLive() && [[0,0],[.22,0],[-.22,0],[0,.22],[0,-.22]].some(([a,b])=>inWetArea(P.position.x+a,P.position.z+b)))shock(wet);
  }
  if(!shocked&&!(s04.active&&(s04.roll>0||s04.death)))anim(moved?'walk':'idle');
  // All energized contact effects now trigger automatically.
  GOOD.forEach((g,i)=>{if(Math.hypot(P.position.x-g.x,P.position.z-g.z)<g.r&&!seen.has(i)){seen.add(i);$('gc').textContent=seen.size;const e=$('toast');e.textContent=i===0?'Güvenli kablo düzeni kaydedildi.':'EKED uygulaması kaydedildi.';e.style.opacity=1;toastT=3}});
 }else if(fx>0){
  fx-=dt;const s=V(...(fxh?.src||[P.position.x,1.3,P.position.z])),chest=P.position.clone().add(V(0,1.3,0)),feet=P.position.clone().add(V(0,.1,0));
  bodyArcs.forEach(a=>{a.visible=true;setArc(a,s,chest,.10)});
  pathArcs.forEach(a=>{a.visible=fxh?.type==='ground';setArc(a,chest,feet,.09)});
  bloom.strength=.3;zap.position.copy(chest);zap.intensity=0;
  // Keep original character materials; no flashing emissive overlay.
  P.rotation.z=.065*Math.sin((1.65-fx)*24);
  if(fx<=0){[...bodyArcs,...pathArcs].forEach(a=>a.visible=false);zap.intensity=0;bloom.strength=.3;P.rotation.z=Math.PI/2;P.position.y=.24;$('pop').style.display='flex'}
 }
 updateEvacuationTimer();
 if(toastT>0&&(toastT-=dt)<=0)$('toast').style.opacity=0;
 aidDoor.rotation.y=THREE.MathUtils.damp(aidDoor.rotation.y,aidOpen?-2.0:0,9,dt);
 P.visible=!inspectMode;
 if(inspectMode){
  const c=inspectCenter();
  const eye=inspectTarget?.alarm?c.clone().add(inspectTarget.alarm.normal.clone().applyAxisAngle(V(0,1,0),inspectYaw).multiplyScalar(inspectDist)).add(V(0,inspectDist*inspectPitch,0)):inspectTarget==='aid'?V(c.x+inspectDist*Math.sin(inspectYaw),c.y+inspectDist*(.12+inspectPitch),c.z-inspectDist*Math.cos(inspectYaw)):inspectTarget==='layout'?V(c.x+inspectDist*Math.sin(inspectYaw*.7),c.y+inspectDist*(.10+inspectPitch),c.z-inspectDist*Math.cos(inspectYaw*.7)):V(c.x+inspectDist*Math.cos(inspectYaw),c.y+inspectDist*(.18+inspectPitch),c.z+inspectDist*Math.sin(inspectYaw));
  cam.position.lerp(eye,.16);
  cam.lookAt(c);
 }else{
  const focus=P.position.clone().add(V(-1.5*Math.sin(orbitYaw),1,-1.5*Math.cos(orbitYaw)));orbitTarget.lerp(focus,.15);
  const flat=orbitDistance*Math.cos(orbitPitch),tgt=orbitTarget.clone().add(V(flat*Math.sin(orbitYaw),orbitDistance*Math.sin(orbitPitch),flat*Math.cos(orbitYaw)));cam.position.lerp(tgt,.13);cam.lookAt(orbitTarget);
 }
 // Only cut away the wall that actually lies between the camera and an indoor target.
 const focus=inspectMode?inspectCenter():orbitTarget;
 const rayDirection=focus.clone().sub(cam.position);
 wallRay.set(cam.position,rayDirection.clone().normalize());wallRay.far=rayDirection.length();
 const inside=P.position.z>=-D&&P.position.z<=D;
 const fade=(m,on)=>{const alpha=on?.12:1;if(m.material.opacity!==alpha||m.material.transparent!==on){m.material.opacity=alpha;m.material.transparent=on;m.material.depthWrite=!on;m.material.needsUpdate=true;}};
 const obstructs=m=>wallRay.intersectObject(m,false).length>0;
 const walls=[leftWall,rightWall,...rearWalls,...frontWall.children.filter(m=>m.isMesh)];
 for(const m of walls)fade(m,inside&&!inspectMode&&obstructs(m));
 const lobbyRoof=ppeStore.userData.roof;
 fade(lobbyRoof,!inspectMode&&P.position.z>D&&P.position.z<D+5.5&&obstructs(lobbyRoof));
 updateRoofVisibility();
 comp.render();requestAnimationFrame(loop);}
ready.push(installAdditionalPanels());
Promise.all(ready).then(()=>{enhanceSubstation();s01Build();s02Build();s03Build();s04Build();restoreScenarioGear();buildBothRowBatteryLights();shadows(deco);applyLighting();$('debugLog').textContent+=' | Solid collisions: '+solidBoxes.length;loop();$('load').style.display='none';let autoS01=false;try{autoS01=sessionStorage.getItem('bubbaStartS01')==='1';sessionStorage.removeItem('bubbaStartS01')}catch{}if(autoS01)s01Start();else{let autoS02=false;try{autoS02=sessionStorage.getItem('bubbaStartS02')==='1';sessionStorage.removeItem('bubbaStartS02')}catch{}if(autoS02)s02Start();else{let autoS03=false;try{autoS03=sessionStorage.getItem('bubbaStartS03')==='1';sessionStorage.removeItem('bubbaStartS03')}catch{}if(autoS03)s03Start();else if(sessionStorage.getItem("bubbaStartS04")==="1"){sessionStorage.removeItem("bubbaStartS04");s04Start();}}}}).catch(e=>{console.error('Factory startup failed',e);$('load').style.display='flex';$('load').textContent='Başlatma hatası: '+e.message;});
addEventListener('resize',()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();R.setSize(innerWidth,innerHeight);comp.setSize(innerWidth,innerHeight)});


// ---- optional realistic models (cabinet rows + transformer) ----
async function installImportedTray(x,z){
 try{
  const model=await new FBXLoader().loadAsync('assets/models/Cable+Tray.fbx');
  let source=null;model.traverse(o=>{if(!source&&o.isMesh&&/cable.?tray.*600/i.test(o.name))source=o;});
  if(!source)throw Error('Straight cable tray mesh not found');
  const geo=source.geometry.clone();geo.computeBoundingBox();const b=geo.boundingBox, size=b.getSize(V(0,0,0)),center=b.getCenter(V(0,0,0));
  // Rebuild the source geometry in room coordinates: shortest axis vertical,
  // longest axis along aisle. Preserve the perforations and original proportions.
  const axes=['x','y','z'].sort((a,b)=>size[a]-size[b]);const a=geo.attributes.position;
  const scale=3/size[axes[2]];for(let i=0;i<a.count;i++){const v=V(a.getX(i),a.getY(i),a.getZ(i)).sub(center);a.setXYZ(i,v[axes[1]]*scale,v[axes[0]]*scale,v[axes[2]]*scale);}a.needsUpdate=true;
  geo.computeVertexNormals();geo.computeBoundingBox();geo.computeBoundingSphere();
  const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
  const mat=new THREE.MeshStandardMaterial({color:0x9ba7ae,metalness:.62,roughness:.48,side:THREE.DoubleSide});
  const width=size[axes[1]]*scale, thickness=size[axes[0]]*scale;
  for(const dz of [-3,0,3]){const tray=new THREE.Mesh(geo,mat);tray.position.set(0,3.55,dz);g.add(tray);}
  for(const dz of [-4.2,-1.5,1.5,4.2]){
   mk(g,width+.20,.10,.13,0x77838d,0,3.39-thickness/2,dz,.48,.45);
   for(const sign of [-1,1])mk(g,.045,2.0,.045,0x7a858d,sign*(width/2+.06),4.4,dz,.5,.4);
  }
  for(let i=0;i<5;i++){const wire=new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,8.8,12),M(i===4?0x48734c:0x30363a,.75));wire.rotation.x=Math.PI/2;wire.position.set((i-2)*width/6,3.55+thickness*.20,0);g.add(wire);}
  shadows(g);registerSolid(g,true);$('debugLog').textContent+=' | Imported perforated cable tray';
 }catch(e){console.warn('Imported tray fallback',e);const g=fbTray();g.position.set(x,0,z);scene.add(g);shadows(g);registerSolid(g,true);}
}
async function buildRows(){
 const g=await load(A.cabinet,()=>null);
 if(g.fallback){[-8,-5.7,-3.4,-1.1,1.2,3.5,5.8,8.1].forEach(z=>{if(Math.abs(z+7)>3.0)cabinet(-W+1.2,z,0);cabinet(W-1.2,z,Math.PI)});return}
 const o=g.scene;o.rotation.y=A.cabRy;o.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(o);o.scale.multiplyScalar(3.2/(b.max.y-b.min.y));o.updateMatrixWorld(true);b.setFromObject(o);
 const cell=new THREE.Group();o.position.set(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);cell.add(o);
 const dep=b.max.x-b.min.x,wid=b.max.z-b.min.z,step=Math.max(2.3,wid+.15);
 $('debugLog').textContent+=' | cabinet.glb: raw fit '+dep.toFixed(2)+'x'+wid.toFixed(2);
 for(let z=-8.4;z<=8.4;z+=step){
  if(Math.abs(z+7)>3.0){const c=cell.clone(true);c.position.set(-W+dep/2+.05,0,z);shadows(c);deco.add(c);registerSolid(c);rowCabinets.push(c)}
  const c2=cell.clone(true);c2.rotation.y=Math.PI;c2.position.set(W-dep/2-.05,0,z);shadows(c2);deco.add(c2);registerSolid(c2);rowCabinets.push(c2)}}
function transformerCompound(){
 const bay=new THREE.Group(),baseZ=-7,halfW=4.3,halfD=3.6,H=2.65,front=baseZ+halfD,back=baseZ-halfD;
 // Flush walking surface; only equipment foundation is raised and collidable.
 mk(bay,8.6,.035,7.2,0x929ba0,0,.017,baseZ,.93);
 const plinth=mk(bay,4.2,.58,2.8,0xb8bec4,0,.29,baseZ,.92);registerSolid(plinth);
 const fence=new THREE.Group();bay.add(fence);const steel=0x53636c,wire=0x8b9ba5;
 function panel(parent,x1,z1,x2,z2,collision=true){
  const len=Math.hypot(x2-x1,z2-z1),g=new THREE.Group();parent.add(g);g.position.set((x1+x2)/2,0,(z1+z2)/2);g.rotation.y=-Math.atan2(z2-z1,x2-x1);
  for(const x of [-len/2,len/2])mk(g,.09,H,.09,steel,x,H/2,0,.5,.65);
  for(const y of [.12,H/2,H-.06])mk(g,len,.065,.065,steel,0,y,0,.5,.65);
  // Real open wire grid, batched into instanced meshes for browser performance.
  const mat=M(wire,.55,.6),step=.14,nv=Math.ceil(len/step),nh=Math.ceil((H-.2)/step),dummy=new THREE.Object3D();
  const v=new THREE.InstancedMesh(new THREE.BoxGeometry(.017,H-.2,.017),mat,nv+1);
  for(let i=0;i<=nv;i++){dummy.position.set(-len/2+i*len/nv,H/2,0);dummy.updateMatrix();v.setMatrixAt(i,dummy.matrix);}g.add(v);
  const h=new THREE.InstancedMesh(new THREE.BoxGeometry(len,.017,.017),mat,nh+1);
  for(let i=0;i<=nh;i++){dummy.position.set(0,.1+i*(H-.2)/nh,0);dummy.updateMatrix();h.setMatrixAt(i,dummy.matrix);}g.add(h);
  if(collision){g.updateWorldMatrix(true,true);solidBoxes.push(new THREE.Box3().setFromObject(g));}return g;
 }
 panel(fence,-halfW,back,halfW,back);panel(fence,-halfW,back,-halfW,front);panel(fence,halfW,back,halfW,front);
 const gap=1.8;panel(fence,-halfW,front,-gap/2,front);panel(fence,gap/2,front,halfW,front);
 const hinge=new THREE.Group();hinge.position.set(-gap/2,0,front);fence.add(hinge);
 const leaf=panel(hinge,.045,0,gap-.045,0,false);mk(hinge,.18,.10,.12,0x252e34,gap-.16,1.15,.08);
 maintainedMaterials.add(firePlate(hinge,['YETKİSİZ GİRİLMEZ','AUTHORIZED ACCESS ONLY','ACCÈS RÉSERVÉ'],1.48,.56,gap/2,1.86,.065,'#a52b25').material);
 const reader=new THREE.Group();reader.position.set(1.03,1.34,front+.10);fence.add(reader);
 mk(reader,.18,.34,.12,0x25313a,0,0,0,.35,.25);mk(reader,.13,.16,.015,0x3f505d,0,-.05,.067,.4);
 readerLED=mk(reader,.10,.035,.02,0xc33a2d,0,.115,.071,.35);readerLED.material.emissive.set(0xc33a2d);readerLED.material.emissiveIntensity=1;maintainedMaterials.add(readerLED.material);
 const readerSign=firePlate(reader,['KART / CARD'],.32,.14,0,.26,.075,'#245b82');maintainedMaterials.add(readerSign.material);
 transformerGate.hinge=hinge;transformerGate.leaf=leaf;transformerGate.z=front;transformerGate.box=new THREE.Box3().setFromObject(hinge);solidBoxes.push(transformerGate.box);
 maintainedMaterials.add(firePlate(fence,['ELEKTRİK TEHLİKESİ','ELECTRICAL DANGER','DANGER ÉLECTRIQUE'],1.75,.64,2.45,1.85,front+.07,'#a56b00').material);
 for(const x of [-halfW-.18,halfW+.18])mk(bay,.12,.012,7.6,0xffd400,x,.012,baseZ,.6);
 for(const z of [back-.18,front+.18])mk(bay,9,.012,.12,0xffd400,0,.012,z,.6);
 // front clearance box and guidance marking
 mk(bay,5.15,.012,.10,0xffd400,0,.013,front+.68,.6); mk(bay,5.15,.012,.10,0xffd400,0,.013,front+2.02,.6);
 mk(bay,.10,.012,1.44,0xffd400,-2.58,.013,front+1.35,.6); mk(bay,.10,.012,1.44,0xffd400,2.58,.013,front+1.35,.6);
 for(const x of [-2.0,-1.2,-.4,.4,1.2,2.0]){ const d1=mk(bay,.34,.01,.05,0xffffff,x,.014,front+1.92,.15); d1.rotation.y=.38; }
 maintainedMaterials.add(firePlate(bay,['TR-01 SERVİS ALANI','KEEP CLEAR 1 m'],1.75,.28,0,.12,front+1.36,'#344954').material);
 // small ID plinth and protective bollards
 mk(bay,1.10,.82,.22,0xd4d8dc,-3.10,.41,front+1.15,.55,.18); maintainedMaterials.add(firePlate(bay,['TR-01','800 kVA'],.72,.36,-3.10,.70,front+1.27,'#344954').material);
 for(const x of [-3.8,3.8]){ const boll=fireCylinder(bay,.08,.08,.92,0xf0c12f,x,.46,front+1.25); boll.material.emissive.set(0x5a4500); mk(bay,.10,.10,.10,0x111111,x,.05,front+1.25,.6,.3); }
 // Visible bonding straps at the equipment foundation.
 for(const x of [-1.55,1.55])mk(bay,.055,.035,.7,0xbaa34a,x,.59,baseZ+1.05,.55,.5);
 return {bay,baseZ};
}
function insideTransformerBay(){return Math.abs(P.position.x)<4.3&&P.position.z>-10.6&&P.position.z<transformerGate.z;}
function nearTransformerGate(){return Math.hypot(P.position.x,P.position.z-transformerGate.z)<2.3;}
function toggleTransformerGate(){
 if(shocked)return;
 const opening=!transformerGate.open;
 // A locked gate can be opened from inside for escape; a card is required outside.
 if(opening&&!insideTransformerBay()&&!accessCard){routeToast('Erişim reddedildi. Girişte TR-01 kartını alın (R).');return;}
 // Contact with the faulty energized handle: no shock simply because PPE is missing.
 if(opening&&!insideTransformerBay()&&transformerCageFault()){shockTransformerCage();return;}
 if(!opening&&Math.abs(P.position.x)<1.1&&Math.abs(P.position.z-transformerGate.z)<.7){routeToast('Kapı alanını boşaltın.');return;}
 transformerGate.open=opening;
 if(readerLED){const c=opening?0x26ce75:0xc33a2d;readerLED.material.color.setHex(c);readerLED.material.emissive.setHex(c);}
 if(opening){
  if(transformerCageFault())routeToast('TEHLİKE: '+transformerLiveSources().join(', ')+' hâlâ enerjili. Kafese temas etmeyin.');
  else if(s01.active&&!s01.done&&!s01.failed&&!s01Ready())routeToast('Kart kabul edildi — bakım izni YOK. Eksik: '+s01MissingRequirements().join(', '));
  else if(!PPE.gloves||!PPE.footwear)routeToast('Kart kabul edildi — İSG uyarısı: izole eldiven ve yalıtkan çizme kontrol edin.');
  else routeToast(s01.active&&!s01.done?'Kart kabul edildi. Bakım güvenliği koşulları tamam.':'Kart kabul edildi. Gerilim yokluğu ayrıca doğrulanmalıdır.');
 }
}
function updateTransformerGate(dt){const g=transformerGate;if(!g.hinge)return;g.hinge.rotation.y=THREE.MathUtils.damp(g.hinge.rotation.y,g.open?-Math.PI/2:0,9,dt);g.hinge.updateWorldMatrix(true,true);g.box.setFromObject(g.hinge);}
async function buildTransformer(){
 const {bay,baseZ}=transformerCompound(); deco.add(bay); shadows(bay);
 const g=await load(A.transformer,()=>null);
 if(g.fallback){procTransformer(baseZ);return}
 const o=g.scene;o.rotation.y=A.transRy;o.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(o);o.scale.multiplyScalar(3.1/(b.max.y-b.min.y));o.updateMatrixWorld(true);b.setFromObject(o);
 o.position.set(-(b.min.x+b.max.x)/2,.58-b.min.y,baseZ-(b.min.z+b.max.z)/2);shadows(o);deco.add(o);registerSolid(o)}
function procTransformer(baseZ=-7){const g=new THREE.Group(),G=0x4a6b3a;
 mk(g,3.2,.22,2.0,0x22262b,0,.12,0,.6,.5);mk(g,2.7,2.25,1.55,G,0,1.36,0,.45,.5);mk(g,2.85,.14,1.7,0x39522c,0,2.55,0,.5,.5);
 for(let i=0;i<10;i++){mk(g,.05,1.8,.72,0x3e5a31,1.42+(i%5)*.13,1.38,-.5+Math.floor(i/5)*1.02,.5,.4);mk(g,.05,1.8,.72,0x3e5a31,-1.42-(i%5)*.13,1.38,-.5+Math.floor(i/5)*1.02,.5,.4)}
 const con=new THREE.Mesh(new THREE.CylinderGeometry(.28,.28,2.15,22),M(G,.45,.5));con.rotation.z=Math.PI/2;con.position.set(0,2.92,-.13);g.add(con);
 for(let k=-1;k<=1;k++){const x=k*.78;const st=new THREE.Mesh(new THREE.CylinderGeometry(.10,.13,.72,14),M(0x8a5a3a,.25));st.position.set(x,2.92,.45);g.add(st);
  for(let r=0;r<4;r++){const d=new THREE.Mesh(new THREE.CylinderGeometry(.24,.24,.05,18),M(0x8a5a3a,.25));d.position.set(x,2.68+r*.15,.45);g.add(d)}
  const t=new THREE.Mesh(new THREE.CylinderGeometry(.035,.035,.23,8),M(0xb0b4ba,.3,1));t.position.set(x,3.46,.45);g.add(t)}
 for(let k=-1;k<=2;k++){const l=new THREE.Mesh(new THREE.CylinderGeometry(.05,.07,.42,12),M(0x222426,.3));l.position.set(-.8+k*.53,2.66,-.64);g.add(l)}
 mk(g,.82,.44,.03,0xffd400,0,1.52,.81,.5);mk(g,.58,.24,.03,0x111111,0,1.52,.83,.5);
 g.position.set(0,.58,baseZ);shadows(g);deco.add(g);registerSolid(g)}

// ---------- built-in fallback shapes (used when a model file is missing) ----------
function fbWorker(){const g=new THREE.Group();mk(g,.8,1.2,.5,0x2a6fdb,0,1.2,0);mk(g,.7,.6,.4,0x333b4d,0,.3,0);
 const h=new THREE.Mesh(new THREE.SphereGeometry(.32,24,16),M(0xf1c27d));h.position.y=2.1;g.add(h);
 return g}
function fbWire(){const g=new THREE.Group();
 const rubber=M(0x2a2d31,.84),rubber2=M(0x32353a,.82),orange=M(0xd58a3e,.58,.05),metal=M(0x77838a,.48,.65),cu=M(0xb87842,.42,.65),boxCol=0xe3e7ea;
 function tube(pts,r,mat){const o=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>V(...p))),34,r,12,false),mat);g.add(o);return o;}
 // A low wall / cabinet connection point at the left, so the loose cable clearly comes from something.
 mk(g,.38,.44,.24,boxCol,-2.55,.30,0,.3,.06);
 mk(g,.42,.05,.18,0x5f6a72,-2.55,.54,0,.45,.3);
 mk(g,.06,.16,.22,0x4e5961,-2.76,.20,0,.5,.25);
 const warn=mk(g,.14,.14,.01,0xf1d04e,-2.37,.30,.121,.5,.1); warn.rotation.y=Math.PI/2;
 const lbl=firePlate(g,['EK KUTUSU','JBOX'],.24,.10,-2.55,.57,.091,'#6b7d89','#eef4f7'); lbl.rotation.y=Math.PI/2;
 // cable glands / terminations leaving the box
 for(const z of [-.055,0,.055]){const gland=fireCylinder(g,.028,.028,.06,metal,-2.34,.18,z);gland.rotation.z=Math.PI/2;}
 // damaged live conductor: clearly from the box, but torn and ending exposed on the floor
 tube([[-2.33,.18,0],[-1.82,.16,-.05],[-1.15,.10,-.12],[-.38,.075,-.04],[.10,.07,.018]],.05,rubber);
 tube([[.10,.07,.018],[.16,.07,.02],[.21,.069,.018]],.028,rubber);
 tube([[.21,.069,.018],[.255,.069,.019],[.302,.068,.018]],.012,cu);
 for(let i=0;i<3;i++){const a=i*Math.PI*2/3;tube([[.245,.069,.018],[.275+Math.cos(a)*.010,.067,.018+Math.sin(a)*.010],[.31+Math.cos(a)*.016,.064,.018+Math.sin(a)*.016]],.0028,cu);}
 // intact floor cables: untidy but actually terminated into a temporary socket/load box
 tube([[-2.33,.24,.055],[-1.74,.16,.22],[-.95,.09,.42],[-.12,.07,.58],[.66,.07,.62],[1.20,.10,.42],[1.48,.14,.28]],.046,rubber2);
 tube([[-2.33,.15,-.055],[-1.65,.14,-.32],[-.86,.09,-.55],[-.08,.07,-.36],[.58,.07,-.14],[1.02,.09,.00],[1.48,.14,.20]],.042,orange);
 // Temporary socket / equipment end so the floor cables look connected instead of floating.
 mk(g,.52,.24,.30,0x59636b,1.74,.17,.28,.45,.28);
 mk(g,.32,.05,.26,0x3d454d,1.74,.315,.28,.45,.22);
 for(const z of [.20,.28,.36]){const gland=fireCylinder(g,.024,.024,.05,metal,1.48,.14,z);gland.rotation.z=Math.PI/2;}
 // industrial plugs / connectors at the load end
 const plug1=fireCylinder(g,.034,.034,.10,0x1d2024,1.39,.14,.28); plug1.rotation.z=Math.PI/2; const boot1=fireCylinder(g,.026,.034,.05,0x2f3438,1.46,.14,.28); boot1.rotation.z=Math.PI/2;
 const plug2=fireCylinder(g,.034,.034,.10,0x1d2024,1.39,.14,.20); plug2.rotation.z=Math.PI/2; const boot2=fireCylinder(g,.026,.034,.05,0xd2873a,1.46,.14,.20); boot2.rotation.z=Math.PI/2;
 // Small support at the source only — showing the installation started correctly.
 mk(g,.08,.18,.22,0x616d75,-2.86,.22,0,.5,.35); mk(g,.08,.18,.22,0x616d75,-2.24,.22,0,.5,.35);
 return g}
function fbMachine(){const g=new THREE.Group();mk(g,2.4,2.4,1.4,0x7b8794,0,1.2,0,.35,.85);mk(g,2.45,.2,1.45,0xffd400,0,.5,0,.5);mk(g,1,.7,.1,0x15191f,0,1.7,.72,.3,.2);
 const w=new THREE.Mesh(new THREE.CylinderGeometry(.04,.04,1.2,8),M(0x2a9d4a));w.position.set(1.3,.9,0);w.rotation.z=.5;g.add(w);return g}
function fbPanel(){const g=new THREE.Group();mk(g,2,3,.6,0x8d99ae,0,1.5,-.3,.4,.8);mk(g,1.5,2.2,.1,0xff4d4d,0,1.7,0,.5);
 const d=mk(g,.1,2.8,1.2,0x6c757d,1.05,1.5,.2,.4,.8);d.rotation.y=.9;return g}
function fbTray(){const g=new THREE.Group();mk(g,.6,.2,8,0x4a4e57,0,3.4,0,.4,.8);mk(g,.35,.15,8,0x2a9d4a,0,3.55,0,.5);
 [-3,0,3].forEach(z=>mk(g,.1,3.4,.1,0x4a4e57,0,1.7,z,.4,.8));return g}
function fbLoto(){const g=new THREE.Group();mk(g,2,2.4,.4,0xe9ecef,0,1.2,.2,.4,.3);mk(g,.5,.5,.1,0xd62828,0,1.6,-.05,.4);return g}



// The supplied assembly contains separate named objects. Bake each mesh's world
// transform into its own wrapper, retaining the original PBR materials/textures.
function assemblyAsset(){
 if(!assemblyAsset.promise)assemblyAsset.promise=gl.loadAsync('assets/models/industrial_electrical_and_panel_assembly_asset.glb').then(g=>{g.scene.updateMatrixWorld(true);return g;});
 return assemblyAsset.promise;
}
async function assemblyPart(indices,height,ry=0){
 const asset=await assemblyAsset(), raw=new THREE.Group();
 const wanted=new Set(indices);
 asset.scene.traverse(o=>{
  if(!o.isMesh)return;
  let n=o, match=false;
  while(n){const i=asset.parser.associations.get(n)?.nodes;if(wanted.has(i)){match=true;break;}n=n.parent;}
  if(!match)return;
  const mesh=o.clone(false);mesh.matrix.copy(o.matrixWorld);mesh.matrixAutoUpdate=false;raw.add(mesh);
 });
 if(!raw.children.length)throw Error('Assembly component missing: '+indices.join(','));
 const turn=new THREE.Group();turn.add(raw);turn.rotation.y=ry;turn.updateMatrixWorld(true);
 let b=new THREE.Box3().setFromObject(turn);turn.scale.setScalar(height/Math.max(.001,b.max.y-b.min.y));turn.updateMatrixWorld(true);b=new THREE.Box3().setFromObject(turn);
 const fitted=new THREE.Group();fitted.add(turn);turn.position.set(-(b.min.x+b.max.x)/2,-b.min.y,-(b.min.z+b.max.z)/2);fitted.updateMatrixWorld(true);return fitted;
}
async function installTrainingStation(x,z,fb){
 try{
  const g=await assemblyPart([18,19,20,21,22,23,24,25],1.15,Math.PI);
  const stand=new THREE.Group();stand.position.set(x,0,z);scene.add(stand);
  mk(stand,.85,.09,.65,0x4d5961,0,.045,0,.5,.6);mk(stand,.12,.76,.14,0x74818a,0,.42,0,.5,.6);g.position.y=.8;stand.add(g);
  // Separate LOTO rack: lockout devices are not implied by the imported control cabinet.
  const rack=new THREE.Group();rack.position.set(1.35,0,0);stand.add(rack);mk(rack,.94,1.1,.08,0xd6b43d,0,1.25,0,.65);mk(rack,.08,.76,.12,0x53636c,0,.38,0,.5,.5);mk(rack,.68,.08,.48,0x53636c,0,.04,0,.5,.5);
  for(let i=0;i<3;i++){let xx=-.28+i*.28;mk(rack,.15,.18,.085,0xbb282d,xx,1.20,.085,.4);const sh=new THREE.Mesh(new THREE.TorusGeometry(.06,.014,8,16,Math.PI),M(0xc3c9cd,.3,.8));sh.position.set(xx,1.31,.085);rack.add(sh);}
  firePlate(rack,['LOTO / EKED','LOCKOUT • TAGOUT'],.83,.23,0,1.66,.055,'#283b4a');
  firePlate(stand,['LOCAL CONTROL','YEREL KONTROL'],.72,.23,0,2.14,-.20,'#344954');
  shadows(stand);registerSolid(stand,true);
 }catch(e){console.warn('Control cabinet fallback',e);const o=fb();o.position.set(x,0,z);scene.add(o);shadows(o);registerSolid(o,true);}
}
async function installGeneratorControl(gen,fallback){
 try{const o=await assemblyPart([18,19,20,21,22,23,24,25],1.5,0);o.position.set(1.35,.18,1.55);gen.add(o);shadows(o);fallback.visible=false;}catch(e){console.warn('Generator control fallback',e);}
}
async function installAdditionalPanels(){
 try{
  // Mounted on the inside front wall, clear of entrance and alarm points.
  for(const [ids,x,h,base,title] of [[[55,56,57,58],-10.5,1.36,.66,'AUX-02 / YARD DISTRIBUTION'],[[26,27,28],11,1.75,.40,'DB-TRAIN / OPEN TRAINING ENCLOSURE']]){
   const o=await assemblyPart(ids,h,Math.PI);o.position.set(x,base,0);scene.add(o);o.updateMatrixWorld(true);let b=new THREE.Box3().setFromObject(o);o.position.z+=D-.10-b.max.z;shadows(o);registerSolid(o,true);
   firePlate(room,[title,'SIMULATION / EĞİTİM'],1.65,.32,x,base+h+.26,D-.18,'#344954').rotation.y=Math.PI;
  }
  // Open enclosure is a de-energized display; real protective devices mounted on a nearby training board.
  const rack=new THREE.Group();rack.position.set(14.0,0,D-.30);room.add(rack);mk(rack,2.1,1.15,.10,0x87939c,0,1.7,0,.6,.4);mk(rack,1.86,.07,.08,0xb7c0c5,0,1.75,-.12,.4,.7);
  const parts=[[34,35,36,37],[12,13,14,15],[29,30,31,32,33],[50,51,52,53,54],[3,4,5,6,7]];
  for(let i=0;i<parts.length;i++){const o=await assemblyPart(parts[i],.32,Math.PI);o.position.set(-.79+i*.395,1.57,-.23);rack.add(o);}
  const plate=firePlate(rack,['ENERJİSİZ EĞİTİM PANOSU','DE-ENERGIZED COMPONENT DISPLAY'],1.96,.25,0,2.44,-.08,'#344954');plate.rotation.y=Math.PI;shadows(rack);registerSolid(rack,true);
 }catch(e){console.warn('Additional asset panels unavailable',e);}
}

// ============= S01 — occupational-safety training only =============
// This is a deliberately abstract training state machine, not a field switching procedure.
const s01Sources=[['Q01','YG şebeke beslemesi'],['Q02','AG trafo çıkışı'],['Q03','Jeneratör / otomatik transfer beslemesi']];
const s01={active:false,failed:false,done:false,accepted:false,guided:true,permit:false,plan:false,ppeExtra:false,clothes:false,shield:false,gearChecked:false,opened:[false,false,false],isolated:[false,false,false],locks:[false,false,false],verified:[false,false],detector:[false,false],earth:false,barrier:false,entered:false,maintenance:false,clear:false,release:false,permitClosed:false,authorized:false,emergency:false,violations:[],earned:new Set(),started:0,view:'',stations:[],models:[]};
const s01Weights={permit:10,ppe:10,isolate:20,lock:15,verify:15,earth:10,area:10,restore:10};
const s01All=a=>a.every(Boolean);
const s01PPE=()=>s01All(Object.values(PPE))&&s01.clothes&&s01.shield;
const s01Isolated=()=>s01All(s01.isolated);
const s01Locked=()=>s01All(s01.locks);
const s01Verified=()=>s01All(s01.verified);
function s01Ready(){return s01.accepted&&s01.permit&&!s01.permitClosed&&accessCard&&s01PPE()&&s01Isolated()&&s01Locked()&&s01Verified()&&s01.earth&&s01.barrier&&!s01.maintenance&&!s01.failed&&!s01.done;}
function s01Score(){return Math.max(0,[...s01.earned].reduce((n,k)=>n+(s01Weights[k]||0),0)-Math.min(40,s01.violations.length*3));}
function s01Credit(){if(s01.permit&&accessCard)s01.earned.add('permit');if(s01PPE())s01.earned.add('ppe');if(s01Isolated())s01.earned.add('isolate');if(s01Locked())s01.earned.add('lock');if(s01Verified())s01.earned.add('verify');if(s01.earth)s01.earned.add('earth');if(s01.barrier&&s01.entered)s01.earned.add('area');}
function s01Reject(msg){if(!s01.violations.includes(msg))s01.violations.push(msg);routeToast(msg);s01Refresh();return false;}
function s01MissingRequirements(){
 const missing=[];
 if(!s01.accepted)missing.push('İş emri');
 if(!s01.permit||s01.permitClosed)missing.push('Geçerli çalışma izni');
 if(!accessCard)missing.push('Yetki kartı');
 const ppeNames={helmet:'Baret',gloves:'İzole eldiven',footwear:'Yalıtkan çizme'};
 for(const [id,name] of Object.entries(ppeNames))if(!PPE[id])missing.push(name);
 if(!s01.clothes)missing.push('Ark koruyucu giysi');
 if(!s01.shield)missing.push('Yüz siperi');
 for(let i=0;i<3;i++)if(!s01.isolated[i])missing.push(s01Sources[i][0]+' izolasyonu');
 for(let i=0;i<3;i++)if(!s01.locks[i])missing.push(s01Sources[i][0]+' EKED');
 if(!s01.verified[0])missing.push('YG gerilim yokluğu');
 if(!s01.verified[1])missing.push('AG gerilim yokluğu');
 if(!s01.earth)missing.push('Geçici topraklama');
 if(!s01.barrier)missing.push('Alan güvenliği');
 if(s01.maintenance)missing.push('Bakım sona erdi; alan teslimi gerekli');
 return missing;
}
function s01UnsafeEntry(){
 const record='Elektriksel güvenlik koşulları tamamlanmadan trafo alanına girildi.';
 if(!s01.violations.includes(record))s01.violations.push(record);
 routeToast('İSG İHLALİ — Bakım onayı yok. Eksik: '+s01MissingRequirements().join(', '));
 s01Refresh();
}
function s01GateClosed(){return !transformerGate.open&&(!transformerGate.hinge||Math.abs(transformerGate.hinge.rotation.y)<.05);}
function s01SyncPower(){
 // Normal supply or standby path can sustain the simulated distribution bus.
 // A disconnected local bus is not evidence of verified absence of voltage.
 mainsOn=!s01.emergency&&((!s01.opened[0]&&!s01.opened[1]&&!s01.isolated[0]&&!s01.isolated[1])||(!s01.opened[2]&&!s01.isolated[2]));applyLighting();
}
function s01Emergency(){if(!s01.active)return;if(!s01.emergency){s01.emergency=true;s01SyncPower();}s01Refresh();}
function s01Fault(){if(!s01.active||s01.done)return;s01.failed=true;s01.violations.push('Kritik elektriksel temas — görev başarısız.');s01Close();s01Refresh();}
// Carry personal equipment only across intentional scenario transitions.
const scenarioGearKey='bubbaScenarioGearV1';
function saveScenarioGear(){
 try{sessionStorage.setItem(scenarioGearKey,JSON.stringify({ppe:{...PPE},clothes:s01.clothes,shield:s01.shield,card:accessCard}));}catch(e){console.warn('KKD aktarımı kaydedilemedi',e);}
}
function restoreScenarioGear(){
 let data;try{const raw=sessionStorage.getItem(scenarioGearKey);sessionStorage.removeItem(scenarioGearKey);if(raw)data=JSON.parse(raw);}catch{}if(!data)return;
 for(const k of Object.keys(PPE))PPE[k]=data.ppe?.[k]===true;
 s01.clothes=data.clothes===true;s01.shield=data.shield===true&&PPE.helmet;
 accessCard=data.card===true;cardModel.visible=!accessCard;$('accessState').textContent=accessCard?'YETKİ KARTI ALINDI':'YETKİ KARTI YOK';refreshPPE();
}
function s01Start(){
 if(s02.active||s03.active||s04.active){if(confirm('S01 için temiz başlangıç?')){saveScenarioGear();sessionStorage.setItem('bubbaStartS01','1');location.reload();}return;}
 if(s01.active){if(!inspectMode&&!movingObstacle&&$('ppePanel').hidden&&$('aidPanel').hidden)s01Open('order');return;}
 if(!$('ppePanel').hidden||!$('aidPanel').hidden||!$('fireInspection').hidden||!$('envInspection').hidden)return routeToast('Önce açık inceleme penceresini kapatın.');
 if(shocked||insideTransformerBay()||transformerGate.open||!mainsOn||inspectMode||movingObstacle){if(confirm('S01 temiz başlangıç gerektirir. Simülasyon yenilensin mi?')){try{saveScenarioGear();sessionStorage.setItem('bubbaStartS01','1')}catch{}location.reload();}return;}
 s01.active=true;s01.started=performance.now();P.position.set(0,0,D+2.4);P.rotation.set(0,0,0);resetOrbit();
 s01.permit=accessCard;refreshPPE();
 $('s01Start').textContent='S01 / İş emri';$('s01Interact').hidden=false;$('s01Hud').hidden=false;s01Refresh();s01Open('order');
}
function s01Close(){s01.view='';$('s01Panel').hidden=true;Object.keys(keys).forEach(k=>keys[k]=0);R.domElement.focus();}
function s01Open(view){if(!s01.active||shocked)return;if(s01.failed||s01.done)view='result';s01.view=view;$('s01Panel').hidden=false;Object.keys(keys).forEach(k=>keys[k]=0);s01Render();}
function s01Near(){if(!s01.active||s01.done||s01.failed)return null;
 if(insideTransformerBay())return {id:'maintenance',label:'Bakım güvenliği'};
 if(nearCard())return {id:'permit',label:'Çalışma izin belgesi'};
 if(nearPPE())return {id:'ppe',label:'Göreve uygun KKD kontrolü'};
 if(nearLayoutBoard())return {id:'plan',label:'Enerji kaynakları / tek hat şeması'};
 return s01.stations.map(st=>({...st,d:Math.hypot(P.position.x-st.x,P.position.z-st.z)})).filter(st=>st.d<st.r).sort((a,b)=>a.d-b.d)[0]||null;
}
function s01Hint(){if(!s01.active||s01.done||s01.failed||inspectMode||shocked)return '';const n=s01Near();if(!n)return '';if(/^q[0-2]$/.test(n.id)){const i=Number(n.id[1]);return n.label+' · U — '+(s01.isolated[i]?'ON':'OFF')+' · Y — '+(s01.locks[i]?'Kilidi kaldır':'EKED tak');}if(n.id==='maintenance')return 'E — Kapı · '+(s01.maintenance?'Bakım tamamlandı':'Eksik güvenlik koşulları');if(n.id==='permit')return 'R — Kart ve çalışma belgesi';if(n.id==='ppe')return 'P — KKD';if(n.id==='tools')return 'U — '+(!s01.detector[0]?'YG dedektörü al':!s01.verified[0]?'YG gerilim testi':!s01.detector[1]?'AG dedektörü al':!s01.verified[1]?'AG gerilim testi':!s01.earth?'Geçici topraklama':!s01.barrier?'Alan koruması':'Ekipman hazır');return 'U — '+n.label;}
function s01Objective(){
 if(s01.failed)return 'Görev başarısız — olay raporunu inceleyin.';if(s01.done)return 'Görev tamamlandı.';if(!s01.accepted)return 'İş emrini kabul edin.';
 if(!s01.guided)return 'Değerlendirme — eksik koşullar için iş emrini inceleyin.';
 if(!accessCard)return 'Girişte R ile kart ve çalışma belgesini alın.';if(!s01PPE())return 'P ile beş KKD öğesini kuşanın.';
 if(!s01.maintenance){if(insideTransformerBay())return 'Alandan çıkın; eksik önlemleri tamamlayın.';if(!s01Isolated())return 'Q01–Q03: U ile OFF.';if(!s01Locked())return 'Kesicilerde Y ile EKED takın.';if(!s01Verified()||!s01.earth||!s01.barrier)return 'Güvenlik ekipmanı rafında U ile gerekli işlemleri yapın.';return 'E ile kart okutun ve trafo alanına girin.';}
 if(insideTransformerBay()||!s01GateClosed())return 'Alandan çıkın ve E ile kapıyı kapatın.';if(s01.earth||s01.barrier)return 'İşletmeye alma istasyonunda U ile alanı teslim edin.';if(s01.locks.some(Boolean))return 'Kesicilerde Y ile EKED kaldırın.';return 'Q01–Q03: U ile ON.';
}
function s01Refresh(){if(!s01.active)return;refreshS01Wear();s01Credit();const status=$('s01Status');status.textContent=s01Objective();$('s01Score').textContent=s01Score()+' / 100';$('s01Violations').textContent=String(s01.violations.length);$('s01Mode').textContent=s01.done?'TAMAMLANDI':s01.failed?'BAŞARISIZ':'S01 · AKTİF';
 for(const st of s01.stations){if(st.source===undefined)continue;const i=st.source;st.lamp.material.color.setHex(s01.isolated[i]?0x27a76a:0xc44035);st.lamp.material.emissive.setHex(s01.isolated[i]?0x27a76a:0xc44035);st.handle.rotation.z=s01.isolated[i]?Math.PI/2:0;st.breakerHandle.rotation.z=s01.opened[i]?Math.PI/2:0;st.lock.visible=s01.locks[i];}
 if(s01.earthModel)s01.earthModel.visible=s01.earth;
 if(s01.permitPaper)s01.permitPaper.visible=!s01.permit||s01.permitClosed;
 if(s01.barrierModel){s01.barrierModel.visible=s01.barrier;if(s01.barrier&&!s01.barrierBoxes){const start=solidBoxes.length;registerSolid(s01.barrierModel,true);s01.barrierBoxes=solidBoxes.slice(start);}else if(!s01.barrier&&s01.barrierBoxes){for(const b of s01.barrierBoxes){const i=solidBoxes.indexOf(b);if(i>=0)solidBoxes.splice(i,1);}s01.barrierBoxes=null;}}
 if(s01.view&&!$('s01Panel').hidden)s01Render();
}
function s01Tick(){if(!s01.active)return;if(!s01.failed&&!s01.done&&insideTransformerBay()&&s01Ready())s01.entered=true;const key=[accessCard,s01PPE(),insideTransformerBay(),transformerGate.open,s01.entered].join('|');if(key!==s01.lastKey){s01.lastKey=key;s01Refresh();}}
// One physical OFF interaction per modeled isolation boundary. No preparation gate on shutdown.
function s01Flip(i){
 if(!s01.active||shocked||s01.failed||s01.done||!Number.isInteger(i)||i<0||i>2||s01Near()?.id!=='q'+i)return false;
 const id=s01Sources[i][0];
 if(!s01.isolated[i]){s01.opened[i]=true;s01.isolated[i]=true;s01SyncPower();s01Refresh();routeToast(id+' — OFF. '+(!PPE.gloves?'UYARI: Göreve uygun izole eldiven kullanın.':'Y — EKED kilidi'));return true;}
 if(s01.locks.some(Boolean)||s01.earth||s01.barrier||insideTransformerBay()||!s01GateClosed())return s01Reject('Enerji verme engellendi: kilit, topraklama, bariyer veya açık trafo kapısı.');
 if(s01.emergency||emergencyLatched||emergencyResetPending)return s01Reject('Önce acil durdurma kilidini açın ve enerji sıfırlama onayı verin.');
 if(!s01.maintenance)return s01Reject('Bakım tamamlanmadan yeniden enerji verilmez.');
 if(!PPE.gloves||!PPE.footwear)routeToast('UYARI: İzole eldiven ve yalıtkan çizme kullanın.');
 s01.clear=true;s01.release=true;s01.permitClosed=true;s01.authorized=true;s01.verified.fill(false);s01.detector.fill(false);
 s01.opened[i]=false;s01.isolated[i]=false;
 
 s01SyncPower();
 if(!s01.isolated.some(Boolean)){s01.earned.add('restore');s01.done=true;s01.finished=performance.now();s01Refresh();s01Open('result');}else{s01Refresh();routeToast(id+' — ON.');}return true;
}
function s01ToggleLock(i){
 if(!s01.active||s01.failed||s01.done||shocked||s01Near()?.id!=='q'+i)return;
 if(!s01.isolated[i])return s01Reject('Önce ilgili beslemeyi OFF konumuna alın.');
 if(s01.locks[i]){if(!s01.maintenance||insideTransformerBay()||!s01GateClosed()||s01.earth||s01.barrier)return s01Reject('Kilidi kaldırmadan önce bakım ve alan teslimi tamamlanmalı.');s01.locks[i]=false;}else{if(s01.maintenance)return;s01.locks[i]=true;}
 s01Refresh();routeToast(s01Sources[i][0]+(s01.locks[i]?' — EKED takıldı.':' — EKED kaldırıldı.'));
}
function s01UseNearby(){
 const n=s01Near();if(!n)return routeToast('S01 ekipmanına yaklaşın (U).');
 if(/^q[0-2]$/.test(n.id))return s01Flip(Number(n.id[1]));
 if(n.id==='permit'){collectCard();return;}
 if(n.id==='ppe'){ $('ppePanel').hidden=false;Object.keys(keys).forEach(k=>keys[k]=0);refreshPPE();return;}
 if(n.id==='plan')return routeToast('Şebeke, AG çıkışı ve jeneratör beslemesini dikkate alın. Z — Plan.');
 if(n.id==='loto')return routeToast('Kesicinin yanında Y ile kişisel EKED kilidini takın.');
 if(n.id==='tools'){
  if(s01.maintenance)return routeToast('Alan teslimi için TR-01 işletmeye alma istasyonuna gidin.');
  if(!s01.detector[0]){s01.detector[0]=true;routeToast('YG dedektörü alındı. U — Sanal gerilim testi.');}
  else if(!s01.verified[0]){if(!s01Isolated()||!s01Locked())return s01Reject('Gerilim testi öncesi üç izolasyon ve EKED gerekli.');s01.verified[0]=true;routeToast('YG gerilim yokluğu doğrulandı.');}
  else if(!s01.detector[1]){s01.detector[1]=true;routeToast('AG dedektörü alındı. U — Sanal gerilim testi.');}
  else if(!s01.verified[1]){if(!s01Isolated()||!s01Locked())return s01Reject('Önce izolasyon ve EKED.');s01.verified[1]=true;routeToast('AG gerilim yokluğu doğrulandı.');}
  else if(!s01.earth){if(!s01Isolated()||!s01Locked()||!s01Verified())return s01Reject('Topraklama öncesi gerilim yokluğu doğrulanmalı.');s01.earth=true;routeToast('Geçici topraklama uygulandı (sanal).');}
  else if(!s01.barrier){s01.barrier=true;routeToast('Çalışma alanı koruması uygulandı.');}
  else routeToast('Güvenlik ekipmanları tamamlandı.');s01Refresh();return;
 }
 if(n.id==='return'){if(!s01.maintenance||insideTransformerBay()||!s01GateClosed())return s01Reject('Bakım sonrası alandan çıkın ve kapıyı kapatın.');s01.clear=true;s01.earth=false;s01.barrier=false;s01Refresh();return routeToast('Alan teslim edildi. Kesicilerde Y ile kilitleri kaldırın, U ile beslemeyi geri verin.');}
 if(n.id==='maintenance')return routeToast(s01.maintenance?'Bakım tamamlandı. Çıkın ve kapıyı kapatın.':'Eksik: '+s01MissingRequirements().join(', '));
}
function s01Act(action,arg){if(!s01.active||shocked||s01.failed||s01.done)return;if(action==='mode'&&!s01.accepted)s01.guided=arg==='guide';else if(action==='accept'){s01.accepted=true;s01Close();}s01Refresh();}
function s01Render(){const box=$('s01Content'),title=$('s01Title');box.replaceChildren();const view=s01.view;
 const text=(t,cls='')=>{const p=document.createElement('p');p.className=cls;p.textContent=t;box.append(p);};
 const btn=(t,a,arg='',done=false)=>{const b=document.createElement('button');b.type='button';b.textContent=(done?'✓  ':'')+t;b.className='s01Action';b.disabled=done;b.onclick=()=>s01Act(a,arg);box.append(b);};
 const heading=t=>{title.textContent=t;};
 if(view==='order'){heading('Bakım iş emri / BE-001');text('TR-01 · 800 kVA · 34,5 / 0,4 kV','s01Meta');text('Transformatörde anormal sıcaklık artışı bildirilmiştir. Yetkili bakım ekibi için güvenli çalışma koşullarını sağlayınız. Bakım tamamlandığında güvenli işletmeye alma işlemlerini gerçekleştiriniz.');text('Bu görevde arıza teşhisi veya onarım yapılmaz.','s01Small');if(!s01.accepted){text('Eğitim biçimi:','s01Meta');btn('Rehberli eğitim — aşama ipuçları','mode','guide',s01.guided);btn('Değerlendirme — iş emri ve etkileşimler','mode','assessment',!s01.guided);}btn('İş emrini kabul et','accept','',s01.accepted);if(s01.accepted&&!s01.maintenance){const missing=s01MissingRequirements();text(missing.length?'Eksik güvenlik koşulları ('+missing.length+')':'Tüm bakım güvenliği koşulları tamamlandı.','s01Meta');for(const m of missing)text('• '+m,'s01Small');}}
 else if(view==='result'){heading(s01.failed?'S01 / Görev başarısız':'S01 / Görev tamamlandı');text('İSG puanı: '+s01Score()+'/100 · İhlal: '+s01.violations.length,'s01Meta');text(s01.failed?'Kritik elektriksel olay nedeniyle görev sonlandırıldı.':'Çalışma izin süreci, izolasyon, elektriksel güvenlik ve işletmeye alma kontrolleri tamamlandı.');if(s01.finished)text('Süre: '+Math.round((s01.finished-s01.started)/1000)+' saniye');for(const v of s01.violations)text('• '+v);}
 else{heading('S01 / İş emri');text(s01Objective());}
 if(view!=='result'&&s01.violations.length)text('Son kayıt: '+s01.violations.at(-1),'s01Warn');
}
function s01Build(){
 // Permanent equipment; deployed temporary protections remain state-dependent.
 function model(g,solid=false){g.visible=true;s01.models.push({group:g,solid});if(solid)registerSolid(g);shadows(g);return g;}
 function station(id,label,x,z,r=2.0){const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);s01.stations.push({id,label,x,z,r,group:g});return g;}
 function plate(g,lines,w,h,x,y,z,bg){const p=firePlate(g,lines,w,h,x,y,z,bg);maintainedMaterials.add(p.material);return p;}
 const permit=new THREE.Group();accessDesk.add(permit);permit.position.set(-.43,1.16,.23);mk(permit,.39,.50,.035,0x76583b,0,0,0,.8);mk(permit,.34,.045,.045,0xaab4b4,0,.21,.026,.5,.4);plate(permit,['ÇALIŞMA İZNİ','ÇİB-001 / TR-01'],.34,.40,0,-.015,.022,'#647455');s01.permitPaper=permit;model(permit);
 const extra=new THREE.Group();ppeStation.add(extra);
 const shieldRack=new THREE.Group();extra.add(shieldRack);mk(shieldRack,.30,.32,.045,0xd3b73c,.57,1.94,.10,.45);const visor=mk(shieldRack,.29,.24,.05,0x647f91,.57,1.84,.145,.25);visor.material.transparent=true;visor.material.opacity=.72;s01.shieldDisplay=shieldRack;
 const suitRack=new THREE.Group();extra.add(suitRack);mk(suitRack,.43,.46,.14,0xb38b38,-.56,2.26,.04,.82);for(const x of [-.80,-.32]){const sleeve=mk(suitRack,.13,.36,.13,0xb38b38,x,2.22,.04,.82);sleeve.rotation.z=x<-.5?-.22:.22;}mk(suitRack,.035,.44,.015,0x514730,-.56,2.26,.119,.7);for(const x of [-.66,-.46])mk(suitRack,.15,.28,.12,0xb38b38,x,1.90,.04,.82);s01.clothesDisplay=suitRack;plate(extra,['ARK KKD / P'],.65,.14,.04,2.49,.16,'#514b36');model(extra);
 for(let i=0;i<3;i++){
  const x=5.7+i*1.48,z=-8.4,g=station('q'+i,s01Sources[i].join(' — '),x,z,1.85);
  const frame=mk(g,1.12,2.2,.83,0x83929a,0,1.1,0,.45,.25);mk(g,1.04,.12,.91,0x39474f,0,.08,0,.55,.4);mk(g,1.01,1.24,.055,0xc6cdd0,0,.88,.442,.5,.25);mk(g,1.01,.57,.055,0x485961,0,1.83,.442,.45,.3);mk(g,.72,.07,.025,0x202a2d,0,1.26,.477,.5,.2);
  plate(g,[s01Sources[i][0],i===0?'YG HÜCRESİ':i===1?'AG ÇIKIŞ':'GEN / ATS'],.94,.33,0,2.01,.48,'#34454b');plate(g,['U — ON / OFF','Y — EKED'],.53,.22,0,.37,.48,'#655829');
  const lamp=mk(g,.12,.12,.045,0xc44035,-.29,1.65,.48,.25);lamp.material.emissive.setHex(0xc44035);lamp.material.emissiveIntensity=.65;maintainedMaterials.add(lamp.material);
  const handle=new THREE.Group();handle.position.set(.17,1.66,.51);g.add(handle);mk(handle,.08,.30,.075,0x242a2d,0,0,0,.45,.35);mk(handle,.17,.065,.09,0xd5b640,0,.11,.01,.45);
  const breakerHandle=new THREE.Group();breakerHandle.position.set(-.14,1.39,.51);g.add(breakerHandle);mk(breakerHandle,.06,.17,.055,0x343d40,0,0,0,.45,.35);mk(breakerHandle,.105,.048,.06,0xcdc9b8,0,.06,0,.45);
  const lock=new THREE.Group();lock.position.set(.17,1.38,.50);g.add(lock);mk(lock,.15,.16,.09,0xb92d29,0,0,.03,.45);const sh=new THREE.Mesh(new THREE.TorusGeometry(.055,.012,8,18,Math.PI),M(0xd1d5d7,.35,.65));sh.position.set(0,.08,.03);lock.add(sh);plate(lock,['DOKUNMA'],.25,.15,.13,-.14,.085,'#9e2624');lock.visible=false;
  Object.assign(s01.stations.at(-1),{source:i,lamp,handle,breakerHandle,lock});model(g,true);
 }
 // Reuse the existing EKED station. The small physical sign is the interaction marker.
 const loto=station('loto','EKED istasyonu',9.35,4,2.2);plate(loto,['EKED İSTASYONU','KİLİT VE ETİKET'],.8,.26,0,2.05,.23,'#6b4e22');model(loto);
 const tools=station('tools','Gerilim dedektörleri ve topraklama',5.8,-5.2,2.0);mk(tools,1.10,1.70,.16,0x5a6970,0,.85,0,.6,.25);mk(tools,1.16,.12,.58,0x3c494e,0,.06,.12,.55,.25);plate(tools,['GÜVENLİK EKİPMANI','YG / AG / TOPRAKLAMA'],1.02,.30,0,1.60,.10,'#455b48');
 // Insulated stick, low voltage two-pole probe and coiled temporary earthing set.
 for(const x of [-.30,-.12]){const rod=fireCylinder(tools,.026,.026,1.10,0xd6a331,x,.78,.16);mk(tools,.075,.15,.075,0x465d69,x,1.32,.17,.45);mk(tools,.06,.18,.08,0x1e272a,x,.27,.17,.5);}
 for(const x of [.18,.32]){mk(tools,.07,.31,.09,0x303e45,x,1.08,.16,.55);mk(tools,.015,.14,.018,0xaeb6b9,x,1.30,.16,.35,.7);}
 for(let j=0;j<3;j++){const coil=new THREE.Mesh(new THREE.TorusGeometry(.16+j*.025,.017,8,24),M(0x44a35d,.55));coil.position.set(.22,.48,.15+j*.012);tools.add(coil);}mk(tools,.21,.10,.06,0xb3bdba,.22,.27,.16,.42,.6);model(tools,true);
 const ret=station('return','İşletmeye alma kontrolü',-5.8,-3.9,2.0);mk(ret,.72,1.25,.54,0x526168,0,.625,0,.55,.25);mk(ret,.88,.16,.63,0x333d40,0,1.33,0,.45,.3);plate(ret,['TR-01','İŞLETMEYE ALMA'],.82,.36,0,1.65,.34,'#455b48');model(ret,true);
 const earth=new THREE.Group();scene.add(earth);earth.position.set(3.1,0,-7.2);mk(earth,.66,.10,.32,0x64727a,0,.05,0,.65,.3);mk(earth,.52,.48,.18,0x7a8b8e,0,.34,-.11,.65,.3);mk(earth,.42,.055,.06,0xbba252,0,.17,.10,.5,.65);for(let i=0;i<3;i++){const x=(i-1)*.14;mk(earth,.07,.08,.065,0xc2c8c5,x,.50,.015,.5,.6);const lead=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x,.50,.055),V(x,.35,.20+i*.025),V(x,.09,.27+i*.02),V(x,.10,.12),V(x,.17,.13)]),24,.016,8,false),M(0x36864d,.6));earth.add(lead);}plate(earth,['GEÇİCİ TOPRAKLAMA','EĞİTİM ONAYI'],.78,.28,0,.76,.02,'#356443');s01.earthModel=earth;model(earth);earth.visible=false;
 const barrier=new THREE.Group();scene.add(barrier);for(const side of [-1,1]){const p=new THREE.Group();p.position.set(side*2.95,0,-2.7);barrier.add(p);for(const x of [-.70,.70]){mk(p,.26,.07,.29,0x303b3e,x,.035,0);mk(p,.07,.92,.07,0xd6b63d,x,.49,0);}for(const y of [.43,.77]){mk(p,1.48,.075,.075,0xe2b644,0,y,0);for(let i=0;i<5;i++)mk(p,.10,.077,.078,0x34393b,-.55+i*.27,y,.003);}plate(p,['ÇALIŞMA VAR'],.75,.24,0,.98,.055,'#9d4a24');}s01.barrierModel=barrier;model(barrier);barrier.visible=false;
 for(const k of ['clothes','shield'])$('s01-ppe-'+k).onclick=()=>{if(!nearPPE())return;if(k==='shield'&&!PPE.helmet&&!s01.shield)return routeToast('Önce bareti kuşanın.');s01[k]=!s01[k];s01.ppeExtra=false;s01.gearChecked=false;refreshPPE();s01Refresh();};
 refreshPPE();$('s01Start').onclick=s01Start;$('s01Close').onclick=s01Close;$('s01Reset').onclick=()=>{if(confirm('S01 baştan başlasın mı? KKD ve yetki kartı korunur.')){try{saveScenarioGear();sessionStorage.setItem('bubbaStartS01','1')}catch{}location.reload();}};
 $('s01Interact').onclick=()=>{if(!s01.active||shocked||inspectMode||movingObstacle||!$('ppePanel').hidden||!$('aidPanel').hidden||!$('fireInspection').hidden||!$('envInspection').hidden)return;s01UseNearby();};
 addEventListener('keydown',e=>{if(!s01.active||e.repeat)return;const k=e.key.toLowerCase();if(k==='escape'&&!$('s01Panel').hidden){s01Close();return;}if((k==='u'||k==='y')&&$('s01Panel').hidden&&!inspectMode&&!shocked&&!movingObstacle&&$('ppePanel').hidden&&$('aidPanel').hidden&&$('fireInspection').hidden&&$('envInspection').hidden){if(k==='y'){const n=s01Near();if(n&&/^q[0-2]$/.test(n.id))s01ToggleLock(Number(n.id[1]));}else s01UseNearby();}});
}

// S02 — independent local panel isolation; educational state model, not field procedure.
var s02={active:false,done:false,failed:false,seen:false,barrier:false,isolated:false,lock:false,detector:false,verified:false,cover:false,earned:new Set(),violations:new Set(),models:[]};
const s02Weights={identify:10,card:10,ppe:10,barrier:10,isolate:15,lock:10,detector:5,verify:10,cover:15,restore:5};
const s02Live=()=>mainsOn&&!s02.isolated;
const s02Score=()=>Math.max(0,[...s02.earned].reduce((n,k)=>n+s02Weights[k],0)-Math.min(40,s02.violations.size*3));
function s02Near(){if(!s02.active||!s02.h)return '';const p=P.position;const dist=o=>Math.hypot(p.x-o.position.x,p.z-o.position.z);if(dist(s02.switchGroup)<1.65)return 'switch';if(dist(s02.toolGroup)<1.6)return 'tool';if(panelDistance(s02.h,p.x,p.z)<2.3)return 'panel';return '';}
function s02Reject(msg){s02.violations.add(msg);routeToast(msg);s02Refresh();}
function s02Close(){$('s02Panel').hidden=true;Object.keys(keys).forEach(k=>keys[k]=0);}
function s02Report(kind){const t=$('s02Title'),b=$('s02Content');t.textContent=kind==='issue'?'Koruyucu kapağı eksik elektrik panosu':kind==='result'?(s02.failed?'S02 — Kritik olay':'S02 — Görev tamamlandı'):'S02 — Elektrik panosu güvenlik kontrolü';b.replaceChildren();const add=(tag,txt)=>{const e=document.createElement(tag);e.textContent=txt;b.append(e);return e;};
 if(kind==='issue'){add('p','GÜVENSİZ DURUM · EP-01 · Doğrudan temas / elektrik arkı riski');add('p','Koruyucu muhafaza eksik olduğu için aktif bölümlere erişim mümkündür. Çalışma alanını koruyun, yetkili müdahale için yerel izolasyonu ve EKED uygulamasını gerçekleştirin.');add('h3','İlgili İSG Mevzuatı ve Teknik Dayanaklar');add('p','Tacettin Takma, Elektrikli Çalışmalarda İş Sağlığı ve Güvenliği, s. 82: erişilebilir gerilimli bölümlere kazara dokunmayı önleyen teknik tedbirler. S. 102: şantiye panolarında kapalı, kilitli ve uygun IP korumalı yapı (şantiye bağlamı).');add('p','EKAT Yönetmeliği md. 5: aktif bölümlere erişimin önlenmesi; 6331 sayılı Kanun md. 5: riskleri kaynağında kontrol etme ve toplu korumaya öncelik.');add('p','Model: 400/230 V AC, 50 Hz. IP sınıfı test edilmemiştir.');for(const [label,url] of [['EKAT Yönetmeliği','https://www.lexpera.com.tr/mevzuat/yonetmelikler/elektrik-kuvvetli-akim-tesisleri-yonetmeligi-2000-24246-11'],['6331 sayılı Kanun','https://mevzuat.adalet.gov.tr/mevzuat/104308?query=6331']]){const a=add('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';b.append(document.createElement('br'));}}
 else if(kind==='result'){add('p','Puan: '+s02Score()+'/100 · İhlal: '+s02.violations.size);for(const v of s02.violations)add('p',v);if(!s02.failed)add('p','Muhafaza takıldı ve yerel besleme güvenli şekilde geri verildi (sanal).');}
 else{add('p','EP-01 dağıtım panosunda koruyucu kapak eksiktir. Tehlikeyi tespit edin ve güvenli çalışma koşullarında muhafazayı tamamlayın.');add('p','R: yetki kartı · P: KKD · E: alan koruması · U: yerel ayırıcı, dedektör, test ve kapak · Y: EKED.');add('p','Pano sol duvarda. Yerel ayırıcı ve AG dedektörü panonun iki yanında.');add('p','Eğitim amaçlı basitleştirilmiş işlem; gerçek elektriksel manevra talimatı değildir.');} $('s02Panel').hidden=false;Object.keys(keys).forEach(k=>keys[k]=0);anim('idle');}
function s02Start(){if(shocked||movingObstacle||inspectMode||padVisibleMenu())return;if(s02.active){s02Report(s02.failed||s02.done?'result':'order');return;}if(s01.active||s03.active||s04.active||!mainsOn||emergencyLatched||emergencyResetPending||insideTransformerBay()||transformerGate.open){if(confirm('S02 için temiz başlangıç?')){saveScenarioGear();sessionStorage.setItem('bubbaStartS02','1');location.reload();}return;}if(!s02.h)return routeToast('EP-01 modeli bulunamadı.');s02.active=true;for(const o of s02.models)o.visible=true;s02.coverMesh.visible=false;s02.barrierMesh.visible=false;s02.lockMesh.visible=false;P.position.set(0,0,D+2.4);resetOrbit();$('s02Hud').hidden=false;$('s02Start').textContent='S02 / İş emri';s02Refresh();s02Report('order');}
function s02Refresh(){if(!s02.active)return;if(accessCard)s02.earned.add('card');if(s01PPE())s02.earned.add('ppe');$('s02Mode').textContent=s02.failed?'S02 · BAŞARISIZ':s02.done?'S02 · TAMAMLANDI':'S02 · AKTİF';$('s02Score').textContent=s02Score()+' / 100';$('s02Violations').textContent=s02.violations.size;$('s02Power').textContent='EP-01: '+(s02Live()?'ENERJİ VAR':'ENERJİ KESİLDİ');$('s02Status').textContent=s02.failed?'Kritik elektriksel olay.':s02.done?'Görev tamamlandı.':!s02.seen?'Açık panoyu tespit edin.':!accessCard?'Yetki kartını alın.':!s01PPE()?'KKD hazırlığı.':!s02.barrier&&!s02.cover?'E — Alanı koruyun.':!s02.isolated?'U — Yerel ayırıcı OFF.':!s02.lock&&!s02.cover?'Y — EKED.':!s02.detector?'U — AG dedektörünü alın.':!s02.verified&&!s02.cover?'U — Pano yanında gerilim kontrolü.':!s02.cover?'U — Muhafazayı takın.':s02.barrier?'E — Alan teslimi.':s02.lock?'Y — Kilidi kaldırın.':'U — Beslemeyi geri verin.';s02.led.material.color.setHex(s02Live()?0xd64030:0x39aa69);s02.handle.rotation.x=s02.isolated?Math.PI/2:0;s02.lockMesh.visible=s02.lock;s02.coverMesh.visible=s02.cover;s02.barrierMesh.visible=s02.barrier;s02.detectorMesh.visible=!s02.detector;refreshS01Wear();}
function s02Tick(){if(!s02.active||s02.failed||s02.done)return;s02Refresh();if(!s02.seen&&s02Near()==='panel'&&!shocked&&!padVisibleMenu()&&!inspectMode&&$('padSetupPanel').hidden){s02.seen=true;s02.earned.add('identify');s02Report('issue');s02Refresh();}}
function s02Fault(){if(s02.active&&!s02.done&&!s02.failed){s02.failed=true;s02.violations.add('Kritik elektriksel olay');s02Close();s02Refresh();}}
function s02Hint(){if(!s02.active||s02.failed||s02.done)return '';const n=s02Near();return n==='switch'?'EP-01 AYIRICI · U — '+(s02.isolated?'ON':'OFF')+' · Y — EKED':n==='tool'?'U — AG gerilim dedektörü':n==='panel'?'EP-01 · '+(s02.cover?'Muhafaza takılı · E — Alan teslimi':!s02.barrier?'E — Alan koruması':!s02.verified?'U — Gerilim kontrolü':'U — Muhafazayı tak') : '';}
function s02Action(k,n){if(s02.failed||s02.done)return;if(n==='switch'){if(k==='u'){if(!s02.isolated){s02.isolated=true;s02.verified=false;s02.earned.add('isolate');if(!PPE.gloves)s02Reject('Ayırıcı işleminde eldiven eksik.');routeToast('EP-01 OFF — Y ile EKED.');}else{if(s02.lock||s02.barrier||!s02.cover||!mainsOn||emergencyLatched||emergencyResetPending)return s02Reject('Enerji verme engellendi: muhafaza, alan teslimi, EKED ve tesis beslemesi kontrol edilmeli.');s02.isolated=false;s02.verified=false;s02.done=true;s02.earned.add('restore');s02Refresh();s02Report('result');}}else if(k==='y'){if(!s02.isolated)return s02Reject('Önce yerel ayırıcı OFF.');if(s02.lock){if(!s02.cover||s02.barrier)return s02Reject('Önce muhafaza ve alan teslimi tamamlanmalı.');s02.lock=false;s02.verified=false;}else{s02.lock=true;s02.earned.add('lock');}routeToast(s02.lock?'EKED takıldı.':'EKED kaldırıldı.');}}
 else if(n==='tool'&&k==='u'){s02.detector=true;s02.earned.add('detector');routeToast('AG gerilim dedektörü alındı.');}
 else if(n==='panel'){if(k==='e'){if(s02.cover){s02.barrier=false;routeToast('Alan teslim edildi.');}else{s02.barrier=true;s02.earned.add('barrier');routeToast('Çalışma alanı korumaya alındı.');}}else if(k==='u'){if(s02.cover)return routeToast('Muhafaza takılı. E — Alan teslimi.');if(!s02.isolated||!s02.lock||!s02.detector||!accessCard||!s01PPE()||!s02.barrier)return s02Reject('Önce yetki, KKD, alan koruması, yerel izolasyon, EKED ve AG dedektörü.');if(!s02.verified){s02.verified=true;s02.earned.add('verify');routeToast('Gerilim yokluğu doğrulandı (sanal). U — Muhafazayı tak.');}else{s02.cover=true;s02.earned.add('cover');routeToast('Koruyucu muhafaza takıldı. E — Alan teslimi.');}}}s02Refresh();}


// S03 — water ingress, leakage current and safe area control.
var s03={active:false,done:false,failed:false,seen:false,barrier:false,isolated:false,lock:false,detector:false,verified:false,valveClosed:false,mopped:false,earned:new Set(),violations:new Set(),models:[]};
const s03Weights={identify:10,card:5,ppe:10,barrier:10,isolate:15,lock:10,detector:5,verify:10,valve:10,mop:10,restore:5};
const s03Score=()=>Math.max(0,[...s03.earned].reduce((n,k)=>n+s03Weights[k],0)-Math.min(40,s03.violations.size*3));
function s03Near(){if(!s03.active)return '';const p=P.position;const dist=o=>o?Math.hypot(p.x-o.position.x,p.z-o.position.z):999;return [['switch',s03.switchGroup],['tool',s03.toolGroup],['valve',s03.valveGroup],['wet',s03.wetGroup]].map(([n,o])=>[n,dist(o)]).filter(v=>v[1]<1.65).sort((a,b)=>a[1]-b[1])[0]?.[0]||'';}
function s03Reject(msg){s03.violations.add(msg);routeToast(msg);s03Refresh();}
function s03Close(){$('s03Panel').hidden=true;Object.keys(keys).forEach(k=>keys[k]=0);}
function wetResearch(host){const add=(tag,txt)=>{const e=document.createElement(tag);e.textContent=txt;host.append(e);return e;};add('h3','ISLAK ORTAMLARDA ELEKTRİKSEL RİSK — GERÇEK VERİLER');add('p','38/135 (%28,1): Smith ve Suruda (1992), ABD NIOSH/OSHA 1984–1986 kayıtlarında taşınabilir elektrikli aletler, cihazlar ve kaynak ekipmanlarıyla ilişkili 135 ölümcül elektrik kazasının 38’inde çalışan su içinde veya ıslak yüzeydeydi. Bu, tüm elektrik kazalarının veya yalnızca su sızıntılarının oranı değildir.');add('p','50 V: HSE, bu düzeydeki temas geriliminin dahi kas ve sinir işlevlerini bozabileceğini belirtir. Islak ortam temas empedansını azaltabilir; su tek başına gerilim kaynağı değildir.');add('p','30 mA: HSE, özellikle ıslak/nemli alanlarda uygun devrelerde bu anma kaçak akım değerini aşmayan RCD ile ek koruma önerir. Bu güvenli vücut akımı sınırı değildir; RCD tüm temasları önlemez.');add('p','Olası kök nedenler: su hattı arızası, yalıtım bozulması, koruma iletkeni/eşpotansiyel bağlantı eksikliği ve hata korumasının açmaması. Yetkili ekip tarafından yalıtım, PE sürekliliği ve uygun hata koruması doğrulanmadan enerji verilmemelidir.');add('p','Gerçek vaka: OSHA kayıt no. 14504575 — su birikintisi içinde çalışan tesisatçı, arızalı elektrikli lamba nedeniyle ölümcül elektrik çarpmasına maruz kalmıştır.');for(const [label,url] of [['NIOSH — Smith & Suruda (1992)','https://stacks.cdc.gov/view/cdc/205921'],['OSHA — Gerçek kaza kaydı','https://www.osha.gov/ords/imis/accidentsearch.accident_detail?id=14504575'],['HSE — Electrical injuries','https://www.hse.gov.uk/electricity/injuries.htm'],['HSE — RCD ve nemli ortamlar','https://www.hse.gov.uk/ELECTRICITY/faq.htm']]){const a=add('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';add('br','');}}
function s03Report(kind){const t=$('s03Title'),b=$('s03Content');t.textContent=kind==='issue'?'Su sızıntısı ve elektriksel tehlike':kind==='result'?(s03.failed?'S03 — Kritik olay':'S03 — Görev tamamlandı'):'S03 — Su sızıntısı güvenlik kontrolü';b.replaceChildren();const add=(tag,txt)=>{const e=document.createElement(tag);e.textContent=txt;b.append(e);return e;};
 if(kind==='issue'){add('p','GÜVENSİZ DURUM · WL-01 · Islak zeminde dolaylı temas / kaçak akım riski');add('p','Duvar hattındaki sızıntı panoların altına yayılmaktadır. Eğitim modelinde yalıtım arızası ve koruyucu açmanın başarısızlığı nedeniyle ıslak alan enerjili kabul edilmiştir.');add('p','Teknik arka plan: Bu eğitim senaryosunda TR-01 için OFWF (Oil Forced Water Forced — zorlanmış yağ ve su dolaşımı) tipi soğutma sistemi varsayılmıştır. Yağ ve su ayrı devrelerde dolaşır; ısı, yağ-su eşanjöründe aktarılır. Sızıntının soğutma suyu hattından kaynaklandığı kabul edilmiştir. Soğutma sistemi bu simülasyonda işlevsel olarak modellenmemiştir.');add('h3','İlgili İSG Mevzuatı ve Teknik Dayanaklar');add('p','Tacettin Takma notları ve elektrik işlerinde emniyet içeriği doğrultusunda; nemli/ıslak ortamlarda çalışma alanı izole edilmeli, enerji güvenli biçimde kesilmeli ve yetkisiz erişim önlenmelidir.');add('p','6331 sayılı Kanun md. 5: riskleri kaynağında kontrol etme. EKAT md. 61: bakım/onarım sırasında tüm ilgili enerji kaynaklarının ayrılması ve gerilim kontrolü.');add('p','Su hatları elektrik dağıtım ekipmanından ayrılmalı; su kesme vanasına kuru ve güvenli servis alanından erişilebilmelidir. Suyun kesilmesi elektriksel izolasyonun yerine geçmez. Bu senaryoda amaç güvenli alan kontrolüdür.');wetResearch(b);}
 else if(kind==='result'){add('p','Puan: '+s03Score()+'/100 · İhlal: '+s03.violations.size);for(const v of s03.violations)add('p',v);if(!s03.failed)add('p','Alan izole edildi, sızıntı yetkili ekip tarafından temsili olarak giderildi ve birikinti temizlendi. Yerel besleme geri verildi (sanal). Servis koridorundaki su vanasını U ile tekrar açabilirsiniz.');}
 else{add('p','WL-01 alanında su sızıntısı elektrik panolarının altına yayılmaktadır. Yetki, KKD, alan koruması, yerel izolasyon ve gerilim doğrulaması sonrası su kaynağını kesin ve birikintiyi temizleyin.');add('p','Teknik arka plan: Bu eğitim senaryosunda TR-01 için OFWF (Oil Forced Water Forced — zorlanmış yağ ve su dolaşımı) tipi soğutma sistemi varsayılmıştır. Yağ ve su ayrı devrelerde dolaşır; ısı, yağ-su eşanjöründe aktarılır. Sızıntının soğutma suyu hattından kaynaklandığı kabul edilmiştir. Soğutma sistemi bu simülasyonda işlevsel olarak modellenmemiştir.');add('p','R: yetki kartı · P: KKD · E: alan koruması · U: ayırıcı, dedektör, vana ve doğrulama · Y: EKED · F: suyu temizle.');add('p','WL-01 ayırıcı ana girişin iç tarafındaki duvarda, girişin solundadır. AG dedektörü ıslak alanın kuru tarafındadır. Su vanası ana girişten çıkınca KKD hazırlık koridorunun sol duvarında, servis kapısına yakın konumdadır.');add('p','Eğitim amaçlı basitleştirilmiş işlem; gerçek tesis talimatı değildir.');}
 $('s03Panel').hidden=false;Object.keys(keys).forEach(k=>keys[k]=0);anim('idle');}
function s03Start(){if(shocked||movingObstacle||inspectMode||padVisibleMenu())return;if(s03.active){s03Report(s03.failed||s03.done?'result':'order');return;}if(s01.active||s02.active||s04.active||!mainsOn||emergencyLatched||emergencyResetPending||insideTransformerBay()||transformerGate.open){if(confirm('S03 için temiz başlangıç?')){saveScenarioGear();sessionStorage.setItem('bubbaStartS03','1');location.reload();}return;}s03.active=true;s03.done=false;s03.failed=false;s03.seen=false;s03.barrier=false;s03.isolated=false;s03.lock=false;s03.detector=false;s03.verified=false;s03.valveClosed=false;s03.mopped=false;s03.earned=new Set();s03.violations=new Set();for(const o of s03.models)o.visible=true;P.position.set(0,0,D+2.4);resetOrbit();$('s03Hud').hidden=false;$('s03Start').textContent='S03 / İş emri';s03Refresh();s03Report('order');}
function s03Refresh(){if(!s03.active)return;if(accessCard)s03.earned.add('card');if(s01PPE())s03.earned.add('ppe');$('s03Mode').textContent=s03.failed?'S03 · BAŞARISIZ':s03.done?'S03 · TAMAMLANDI':'S03 · AKTİF';$('s03Score').textContent=s03Score()+' / 100';$('s03Violations').textContent=s03.violations.size;$('s03Power').textContent='WL-01: '+(!mainsOn||s03.isolated?'ENERJİ KESİLDİ':'ENERJİ VAR')+' · Su: '+(s03.valveClosed?'KESİLDİ':s03.inspected&&s03.mopped?'AÇIK · SIZINTI YOK':'AKIYOR');$('s03Status').textContent=s03.failed?'Kritik elektriksel olay.':s03.done?'Görev tamamlandı.':!s03.seen?'Islak alanı tespit edin.':!accessCard?'Yetki kartını alın.':!s01PPE()?'KKD hazırlığı.':!s03.barrier&&!s03.mopped?'E — Alanı koruyun.':!s03.isolated?'U — Yerel ayırıcı OFF.':!s03.lock&&!s03.mopped?'Y — EKED.':!s03.detector?'U — AG dedektörünü alın.':!s03.verified&&!s03.mopped?'U — Islak alan yanında gerilim kontrolü.':!s03.valveClosed?'U — Giriş servis koridorundaki su vanasını kapatın.':!s03.mopped?'F — Birikintiyi temizleyin.':!s03.inspected?'U — Bakım sonrası güvenlik kontrolü.':s03.barrier?'E — Alan teslimi.':s03.lock?'Y — Kilidi kaldırın.':'U — Beslemeyi geri verin.';if(s03.led)s03.led.material.color.setHex(!mainsOn||s03.isolated?0x39aa69:0xd64030);if(s03.handle)s03.handle.rotation.x=s03.isolated?Math.PI/2:0;if(s03.lockMesh)s03.lockMesh.visible=s03.lock;if(s03.barrierMesh)s03.barrierMesh.visible=s03.barrier;if(s03.detectorMesh)s03.detectorMesh.visible=!s03.detector;if(s03.valveWheel)s03.valveWheel.rotation.x=s03.valveClosed?1.2:0;refreshS01Wear();}
function s03Tick(){if(!s03.active||s03.failed||s03.done)return;s03Refresh();if(!s03.seen && Math.hypot(P.position.x+10.9,P.position.z-5)<3.0&&!inWetArea(P.position.x,P.position.z) && !shocked && !padVisibleMenu() && !inspectMode && $('padSetupPanel').hidden){s03.seen=true;s03.earned.add('identify');s03Report('issue');s03Refresh();}}
function s03Fault(){if(s03.active&&!s03.done&&!s03.failed){s03.failed=true;s03.violations.add('Kritik elektriksel olay');s03Close();s03Refresh();}}
function s03Hint(){if(!s03.active||s03.failed)return '';const n=s03Near();if(s03.done)return n==='valve'?'U — Su vanasını '+(s03.valveClosed?'aç':'kapat'):'';return n==='switch'?'WL-01 AYIRICI · U — '+(s03.isolated?'ON':'OFF')+' · Y — EKED':n==='tool'?'U — AG gerilim dedektörü':n==='valve'?'U — Su vanası '+(s03.valveClosed?'Aç':'Kapat'):n==='wet'?(s03.mopped?(s03.inspected?'Alan temiz · E — Alan teslimi':'U — Elektriksel güvenlik kontrolü'):!s03.barrier?'E — Alan koruması':!s03.verified?'U — Gerilim kontrolü':'F — Suyu temizle') : '';}
function s03Action(k,n){if(s03.failed)return;if(s03.done){if(n==='valve'&&k==='u'&&s03.inspected&&s03.mopped){s03.valveClosed=!s03.valveClosed;s03Refresh();routeToast(s03.valveClosed?'Su vanası kapatıldı.':'Su beslemesi geri verildi — sızıntı yok (temsili).');}return;}if(n==='switch'){if(k==='u'){if(!s03.isolated){s03.isolated=true;s03.verified=false;s03.earned.add('isolate');if(!PPE.gloves)s03Reject('Ayırıcı işleminde eldiven eksik.');routeToast('WL-01 OFF — Y ile EKED.');}else{if(s03.lock||s03.barrier||!s03.mopped||!s03.inspected||!s03.valveClosed||!mainsOn||emergencyLatched||emergencyResetPending)return s03Reject('Enerji verme engellendi: alan teslimi, su kontrolü, EKED ve tesis beslemesi tamamlanmalı.');s03.isolated=false;s03.verified=false;s03.done=true;s03.earned.add('restore');s03Refresh();s03Report('result');}}else if(k==='y'){if(!s03.isolated)return s03Reject('Önce yerel ayırıcı OFF.');if(s03.lock){if(!s03.mopped||s03.barrier)return s03Reject('Önce su temizliği ve alan teslimi tamamlanmalı.');s03.lock=false;s03.verified=false;}else{s03.lock=true;s03.earned.add('lock');}routeToast(s03.lock?'EKED takıldı.':'EKED kaldırıldı.');}}
 else if(n==='tool'&&k==='u'){s03.detector=true;s03.earned.add('detector');routeToast('AG gerilim dedektörü alındı.');}
 else if(n==='valve'&&k==='u'){if(s03.valveClosed)return routeToast('Su vanası kapalı; görev tamamlandıktan sonra U ile tekrar açılabilir.');s03.valveClosed=true;if(s03.valveClosed)s03.earned.add('valve');routeToast(s03.valveClosed?'Su vanası kapatıldı.':'Su vanası açıldı.');}
 else if(n==='wet'){if(k==='e'){if(s03.mopped){if(!s03.inspected)return s03Reject('Önce U ile bakım sonrası elektriksel güvenlik kontrolü.');s03.barrier=false;routeToast('Alan teslim edildi.');}else{s03.barrier=true;s03.earned.add('barrier');routeToast('Islak alan korumaya alındı.');}}
  else if(k==='u'){if(s03.mopped&&s03.barrier&&s03.isolated&&s03.lock&&s03.verified){s03.inspected=true;routeToast('Yetkili ekip: sızıntı giderildi; yalıtım, PE ve hata koruması kontrolü tamamlandı (temsili). E — Alan teslimi.');s03Refresh();return;}if(!s03.barrier||!s03.isolated||!s03.lock||!s03.detector||!accessCard||!s01PPE())return s03Reject('Önce yetki, KKD, alan koruması, yerel izolasyon, EKED ve AG dedektörü.');if(!s03.verified){s03.verified=true;s03.earned.add('verify');routeToast('Gerilim yokluğu doğrulandı (sanal). U — vana / F — temizlik.');}else routeToast('Gerilim doğrulandı. Su kaynağını kesin ve F ile birikintiyi temizleyin.');}
  else if(k==='f'){if(!s03.barrier||!s03.isolated||!s03.lock||!s03.verified||!s03.valveClosed)return s03Reject('Temizlikten önce alan koruması, izolasyon, EKED, gerilim doğrulaması ve vana kapatma gerekli.');s03.mopped=true;s03.earned.add('mop');routeToast('Birikinti temizlendi. U — Elektriksel güvenlik kontrolü.');}}
 s03Refresh();}
function s03Build(){const wet=BAD[1],x=-W+.55,z=5.15;const group=(xx,zz)=>{const g=new THREE.Group();g.position.set(xx,0,zz);scene.add(g);s03.models.push(g);return g;};const plate=(g,lines,ww,hh,xx,yy,zz)=>{const p=firePlate(g,lines,ww,hh,xx,yy,zz,'#365663');p.rotation.y=Math.PI/2;maintainedMaterials.add(p.material);return p;};
 const sw=group(-7.0,D-.40);sw.rotation.y=Math.PI/2;s03.switchGroup=sw;mk(sw,.72,1.55,.72,0x63727a,0,.775,0,.55,.3);plate(sw,['WL-01','YEREL AYIRICI'],.65,.34,.37,1.32,0);s03.led=mk(sw,.055,.15,.15,0xd64030,.39,1.0,-.20);s03.handle=mk(sw,.14,.22,.065,0x252a2a,.40,.81,.12);s03.lockMesh=mk(sw,.12,.16,.10,0xdba52d,.47,.60,.12);plate(sw,['U — ON/OFF','Y — EKED'],.64,.26,.37,.35,0);
 const tools=group(-11.0,8.0);s03.toolGroup=tools;mk(tools,.65,1.12,.72,0x66737a,0,.56,0,.55,.3);plate(tools,['AG GERİLİM','DEDEKTÖRÜ'],.65,.30,.34,.87,0);const detector=new THREE.Group();tools.add(detector);s03.detectorMesh=detector;for(const zz of [-.10,.10]){mk(detector,.08,.24,.075,0xe5b638,.12,1.26,zz);mk(detector,.02,.13,.02,0x889297,.12,1.44,zz);} 
 // Remote water shutoff on the dry vestibule wall, clear of electrical cabinets.
 const vg=group(-3.62,D+4.65);s03.valveGroup=vg;
 const pipeMat=0x687c83;
 const route=new THREE.Group();scene.add(route);s03.models.push(route);
 const points=[V(leakX,4.15,9.3),V(leakX,4.15,D-.35),V(-3.62,4.15,D-.35),V(-3.62,3.35,D-.35),V(-3.62,3.35,D+4.65),V(-3.62,1.38,D+4.65),V(-3.62,.22,D+4.65)];
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],v=b.clone().sub(a);const tube=fireCylinder(route,.085,.085,v.length(),pipeMat,0,0,0);tube.position.copy(a).add(b).multiplyScalar(.5);tube.quaternion.setFromUnitVectors(V(0,1,0),v.normalize());}
 for(const a of points.slice(1,-1)){const elbow=new THREE.Mesh(new THREE.SphereGeometry(.095,12,10),M(pipeMat,.55,.35));elbow.position.copy(a);route.add(elbow);}
 fireCylinder(vg,.15,.15,.30,0x506775,0,1.38,0);
 for(const yy of [1.19,1.57])fireCylinder(vg,.17,.17,.075,0x899397,0,yy,0);
 const stem=fireCylinder(vg,.045,.045,.24,0x9a9d93,.19,1.38,0);stem.rotation.z=Math.PI/2;
 const wheel=new THREE.Group();wheel.position.set(.34,1.38,0);vg.add(wheel);s03.valveWheel=wheel;
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.20,.031,10,32),M(0xb73b2d,.55,.35));ring.rotation.y=Math.PI/2;wheel.add(ring);
 for(const a of [0,Math.PI/3,2*Math.PI/3]){const arm=mk(wheel,.035,.38,.035,0xb73b2d,0,0,0);arm.rotation.x=a;}
 plate(vg,['SERVİS ALANI','SU KESME VANASI','U — AÇ / KAPAT'],.85,.44,.22,2.05,0);
 const wg=group(-10.9,5.0);s03.wetGroup=wg;const barrier=new THREE.Group();wg.add(barrier);s03.barrierMesh=barrier;
 for(const zz of [-2.45,0,2.45]){mk(barrier,.36,.07,.36,0x30352e,-.48,.04,zz);mk(barrier,.07,1.03,.07,0xe4b741,-.48,.55,zz);}
 for(const zz of [-1.225,1.225]){mk(barrier,.065,.12,2.45,0xe4b741,-.48,.85,zz);for(let i=0;i<6;i++)mk(barrier,.075,.125,.16,0x30352e,-.48,.85,zz-1.0+i*.4);}
 plate(barrier,['DİKKAT — ISLAK ZEMİN','ELEKTRİKSEL RİSK'],1.05,.34,-.43,1.10,0);
 // Mark the two dry-side interaction points independently of the barrier.
 plate(wg,['WL-01','E — ALAN KORUMASI'],.76,.28,.05,1.55,-.80);
 for(const o of s03.models){shadows(o);o.visible=false;}
 $('s03Start').onclick=s03Start;$('s03Close').onclick=s03Close;$('s03Reset').onclick=()=>{if(confirm('S03 baştan başlasın mı? KKD ve yetki kartı korunur.')){saveScenarioGear();sessionStorage.setItem('bubbaStartS03','1');location.reload();}};
 window.addEventListener('keydown',e=>{if(!$('s03Panel').hidden){e.stopImmediatePropagation();if(e.key==='Escape')s03Close();return;}if(!s03.active||s03.failed||e.repeat||shocked||inspectMode||movingObstacle||padVisibleMenu()||!$('padSetupPanel').hidden)return;const k=e.key.toLowerCase(),n=s03Near();if(s03.done&&!(n==='valve'&&k==='u'))return;if((n==='switch'&&['u','y'].includes(k))||(n==='tool'&&k==='u')||(n==='valve'&&k==='u')||(n==='wet'&&['e','u','f'].includes(k))){e.stopImmediatePropagation();e.preventDefault();s03Action(k,n);}},true);
}
// Independent battery task lighting: local to EP-01, permanent in all modes.
function buildPanelBatteryLights(b){
 const x=b.max.x,z=(b.min.z+b.max.z)/2,cy=(b.min.y+b.max.y)/2,w=b.max.z-b.min.z,h=b.max.y-b.min.y;
 function fixture(xx,yy,zz,height,width){
  const g=new THREE.Group();g.position.set(xx,yy,zz);scene.add(g);
  mk(g,.20,height+.10,width+.12,0x343b3c,0,0,0,.6,.3);
  const lens=mk(g,.06,height,width,0xe5e9dc,.12,0,0,.5);
  lens.material.emissive.set(0xfff1d8);lens.material.emissiveIntensity=.035;maintainedMaterials.add(lens.material);
  return {g,lens};
 }
 function taskLight(lens,position,target,intensity,angle){
  const l=new THREE.SpotLight(0xfff0dc,0,4.6,angle,.8,2);
  l.position.set(...position);l.target.position.set(...target);
  scene.add(l,l.target);backupLights.push(l);l.userData.panelBattery=intensity;l.userData.lens=lens.material;
 }
 // Broad top strip, with three overlapping pools of light rather than a bright central hotspot.
 const topY=b.max.y+.28,top=fixture(x+.09,topY,z,.15,w+.20);
 for(const f of [-.34,0,.34])taskLight(top.lens,[x+.85,topY-.05,z+w*f],[x+.10,cy+.08,z+w*f],18,Math.PI/3.5);
 const sign=firePlate(top.g,['AKÜ DESTEKLİ BAKIM AYDINLATMASI'],Math.max(.9,w),.20,.14,.27,0,'#53563e');sign.rotation.y=Math.PI/2;maintainedMaterials.add(sign.material);
 // Vertical side strips fill the full enclosure height and illuminate nearby controls.
 for(const side of [-1,1]){
  const zz=z+side*(w/2+.28),sideLamp=fixture(x+.09,cy,zz,Math.max(.45,h*.86),.12);
  for(const f of [-.26,.26])taskLight(sideLamp.lens,[x+.80,cy+h*f,zz+side*.12],[x+.10,cy+h*f,z+side*w*.22],12,Math.PI/3.2);
 }
}
// Battery-backed task lighting along both distribution cabinet rows.
// Fit to actual cabinet bounds, including procedural fallback cabinets.
function buildBothRowBatteryLights(){
 // Alternate fixtures along the left wall in spatial order; retain every right-wall fixture.
 const leftRow=rowCabinets.filter(c=>c.position.x<0).sort((a,b)=>a.position.z-b.position.z);
 const litLeft=new Set(leftRow.filter((c,i)=>i%2===0));
 for(const cabinet of rowCabinets){
  if(cabinet.position.x<0&&!litLeft.has(cabinet))continue;
  cabinet.updateWorldMatrix(true,true);
  const b=new THREE.Box3().setFromObject(cabinet);
  if(b.isEmpty())continue;
  const inward=cabinet.position.x<0?1:-1;
  const x=inward>0?b.max.x:b.min.x,z=(b.min.z+b.max.z)/2,w=b.max.z-b.min.z;
  const y=b.max.y+.16,cy=(b.min.y+b.max.y)/2;
  const g=new THREE.Group();g.position.set(x+inward*.04,y,z);g.rotation.y=inward>0?0:Math.PI;scene.add(g);
  const span=Math.max(.35,w*.93);
  mk(g,.18,.15,span+.08,0x343b3c,0,0,0,.6,.3);
  const lens=mk(g,.13,.055,span,0xe5e9dc,.045,-.085,0,.5);
  lens.material.emissive.set(0xfff1d8);lens.material.emissiveIntensity=.035;maintainedMaterials.add(lens.material);
  // Two broad, gentle overlapping beams cover the cabinet from top to bottom.
  for(const f of [-.28,.28]){
   const l=new THREE.SpotLight(0xfff0dc,0,5.0,Math.PI/3.2,.9,2);
   l.position.set(x+inward*1.05,y-.08,z+w*f);
   l.target.position.set(x+inward*.02,cy-.20,z+w*f);
   scene.add(l,l.target);backupLights.push(l);
   l.userData.panelBattery=19;l.userData.lens=lens.material;
  }
 }
}
function s02Build(){const h=BAD.find(h=>h.wallPanel),b=h?.contactBox;if(!b)return;s02.h=h;const z=(b.min.z+b.max.z)/2,w=b.max.z-b.min.z,ht=b.max.y-b.min.y,x=b.max.x;
 buildPanelBatteryLights(b);
 const group=(xx,zz)=>{const g=new THREE.Group();g.position.set(xx,0,zz);scene.add(g);s02.models.push(g);return g;};const plate=(g,lines,ww,hh,xx,yy,zz)=>{const p=firePlate(g,lines,ww,hh,xx,yy,zz,'#344954');p.rotation.y=Math.PI/2;maintainedMaterials.add(p.material);return p;};
 const c=group(x+.045,z);s02.coverMesh=c;mk(c,.075,ht+.07,w+.08,0x667983,0,(b.min.y+b.max.y)/2,0,.55,.35);mk(c,.11,.075,.27,0x242a2b,.075,(b.min.y+b.max.y)/2,.3);plate(c,['EP-01','400/230 V'],Math.min(w*.8,.8),.25,.05,b.max.y-.25,0);plate(c,['ELEKTRİK TEHLİKESİ'],Math.min(w*.8,.9),.23,.05,b.min.y+.35,0);
 const sw=group(-W+.48,b.min.z-1.05);s02.switchGroup=sw;mk(sw,.72,1.55,.72,0x63727a,0,.775,0,.55,.3);plate(sw,['EP-01','YEREL AYIRICI'],.65,.34,.37,1.32,0);s02.led=mk(sw,.055,.15,.15,0xd64030,.39,1.0,-.20);s02.handle=mk(sw,.14,.22,.065,0x252a2a,.40,.81,.12);s02.lockMesh=mk(sw,.12,.16,.10,0xdba52d,.47,.60,.12);plate(sw,['U — ON/OFF','Y — EKED'],.64,.26,.37,.35,0);
 const tools=group(-W+.48,b.max.z+1.05);s02.toolGroup=tools;mk(tools,.65,1.12,.72,0x66737a,0,.56,0,.55,.3);plate(tools,['AG GERİLİM','DEDEKTÖRÜ'],.65,.30,.34,.87,0);const detector=new THREE.Group();tools.add(detector);s02.detectorMesh=detector;for(const zz of [-.10,.10]){mk(detector,.08,.24,.075,0xe5b638,.12,1.26,zz);mk(detector,.02,.13,.02,0x889297,.12,1.44,zz);}
 const bar=group(x+.85,z);s02.barrierMesh=bar;for(const zz of [-w/2-.3,w/2+.3]){mk(bar,.32,.07,.32,0x333833,0,.035,zz);mk(bar,.07,1.05,.07,0xe5b73b,0,.55,zz);}mk(bar,.07,.08,w+.6,0xe5b73b,0,.83,0);plate(bar,['DİKKAT — ÇALIŞMA VAR'],Math.min(w+.4,1.15),.25,.05,1.04,0);
 for(const o of s02.models){shadows(o);o.visible=false;} // No new solids: the existing panel collision remains; training fixtures are visual.
 $('s02Start').onclick=s02Start;$('s02Close').onclick=s02Close;$('s02Reset').onclick=()=>{if(confirm('S02 baştan başlasın mı? KKD ve yetki kartı korunur.')){saveScenarioGear();sessionStorage.setItem('bubbaStartS02','1');location.reload();}};
 window.addEventListener('keydown',e=>{if(!$('s02Panel').hidden){e.stopImmediatePropagation();if(e.key==='Escape')s02Close();return;}if(!s02.active||s02.failed||s02.done||e.repeat||shocked||inspectMode||movingObstacle||padVisibleMenu()||!$('padSetupPanel').hidden)return;const k=e.key.toLowerCase(),n=s02Near();if((n==='switch'&&['u','y'].includes(k))||(n==='tool'&&k==='u')||(n==='panel'&&['e','u'].includes(k))){e.stopImmediatePropagation();e.preventDefault();s02Action(k,n);}},true);
}

// S04 — branching fire response, independent of maintenance scenarios.
const S04_DEMO={grow:8,spread:[34,38,42],critical:44,breath:38,collapse:49};
const s04={active:false,done:false,failed:false,seen:false,role:null,stage:0,age:0,elapsed:0,exposure:0,smokeLoad:0,burning:false,burnTime:0,roll:0,death:null,carried:null,spray:0,extinguished:false,alarm:false,cut:false,exit:false,violations:new Set(),flames:[],smoke:[]};
function s04Distance(){return Math.hypot(P.position.x-s04.x,P.position.z-s04.z);}
function s04Close(){$('s04Panel').hidden=true;Object.keys(keys).forEach(k=>keys[k]=0);R.domElement.focus();}
function s04Report(kind){
 const b=$('s04Content');b.replaceChildren();$('s04Title').textContent=kind==='choice'?'Yangın tespit edildi!':kind==='result'?(s04.failed?'S04 — Kritik olay':'S04 — Tahliye değerlendirmesi'):'S04 — Elektrik kaynaklı yangın ve acil tahliye';
 const add=(tag,txt)=>{const e=document.createElement(tag);e.textContent=txt;b.append(e);return e;};
 $('s04Close').hidden=kind==='choice';$('s04Reset').hidden=kind==='choice';
 if(kind==='choice'){
 add('p','Elektrik panosunda yangın tespit edildi. Alarmı çalıştırın, güvenli tahliye yolunu belirleyin. Yangınla mücadele eğitiminiz ve görevlendirmeniz var mı?');
 for(const [role,label] of [['trained','Evet — Eğitimli ve görevliyim'],['untrained','Hayır — Eğitimim veya yetkim yok']]){const btn=add('button',label);btn.className='primary';btn.style.cssText='display:block;width:100%;margin:12px 0';btn.onclick=()=>{s04.role=role;s04Close();s04Refresh();};}
 add('p','Bu seçim yalnızca eğitim senaryosuna aittir; gerçek bir yetki belgesi değildir. Her iki yol da güvenli tahliye ile tamamlanabilir.');
 }else if(kind==='result'){
 add('h3','OLAY SONUCU');add('p','Puan: '+s04Score()+' / 100 · İhlal: '+s04.violations.size+' · Süre: '+s04.elapsed.toFixed(1)+' s (simülasyon)');
 add('p','Personel: '+(s04.role==='trained'?'Eğitimli ve görevli':s04.role==='untrained'?'Eğitimsiz / yetkisiz':'Belirlenmedi'));
 add('p','Alarm: '+(s04.alarm?'Etkin':'Etkinleştirilmedi')+' · Enerji: '+(s04.cut?'Kesildi':'Kesilmedi')+' · Yangın: '+(s04.extinguished?'Söndürüldü (simülasyon)':'Müdahale ekibine bırakıldı'));
 add('p',s04.failed?'Kritik olay nedeniyle görev tamamlanamadı.':'Toplanma alanına ulaşıldı. Gerçek tesiste yoklama ve acil durum ekibinin talimatları beklenir.');
 add('p','Duman maruziyeti (oyun göstergesi): '+s04.exposure.toFixed(1)+' · Yanma süresi: '+s04.burnTime.toFixed(1)+' s. '+(s04.death?'Simüle ölüm nedeni: '+s04.death:''));add('p','Kaldırılan engel: '+(4-remaining())+'/4 · Yangın yayılım aşaması: '+(s04.stage+1)+'/4');for(const v of s04.violations)add('p','• '+v);
 }else{add('p','Sağ pano sırasında başlayan elektrik kaynaklı yangını tespit edin. Güvenli koridordaki ACİL MÜDAHALE istasyonunda L, K ve U işlemleri yapılabilir. Alarmı güvenli noktadan çalıştırın. Enerjiyi yalnızca güvenli ve yetkili işlem mümkünse kesin. Alternatif acil çıkışı kullanarak arka toplanma alanına ulaşın.');add('p','L: Alarm · K: Acil enerji kesme · U: Söndürücü al / bırak · F: Sınırlı eğitim müdahalesi · E: Kapı. Gamepad: □ bağlama göre alarm, söndürücü veya müdahale; ↑ enerji kesme.');}
 if(kind!=='choice'){add('h3','İLGİLİ İSG MEVZUATI VE TEKNİK DAYANAKLAR');add('p','6331 sayılı Kanun, Madde 11–12: eğitimli ve donanımlı acil durum personeli görevlendirilmesi ve ciddi tehlikede güvenli yere tahliye. İşyerlerinde Acil Durumlar Hakkında Yönetmelik, Madde 5, 6, 10 ve 11: güvenli enerji kesme, bildirim, müdahale ve tahliye düzenlemeleri ile acil durum ekipleri.');for(const [label,url] of [['6331 sayılı Kanun','https://mevzuat.adalet.gov.tr/mevzuat/104308?query=6331'],['İşyerlerinde Acil Durumlar Hakkında Yönetmelik','https://orhanelidh.saglik.gov.tr/TR-537816/isyerlerinde-acil-durumlar-hakkinda-yonetmelik.html']]){const link=add('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.style.display='block';}add('p','Yangın tespitinden sonra yayılım devam eder; alarm ve enerji kesme tek başına yanmayı durdurmaz. Yalnızca güvenli ve uygun söndürücü müdahalesi yayılımı azaltır. Yangın büyümesi, mesafeler ve süreler oyun varsayımlarıdır; gerçek yangın güvenliği sınırları değildir. Söndürme zorunlu değildir. 112 bildirimi ve yoklama gerçek acil durum planına göre yürütülür.');}
 if(kind!=='choice'){add('h3','DUMAN, CO VE TERMAL YANIK RİSKİ');add('p','Karbon monoksit renksiz ve kokusuzdur. Yangın dumanı CO ve diğer zararlı maddeler içerebilir. Baş dönmesi, güçsüzlük, nefes darlığı, bilinç kaybı ve ölüm görülebilir. Engellerle uğraşmak maruziyeti uzatır. Temiz havaya güvenli tahliye ve 112 bildirimi gerekir. Giysi tutuşursa koşma; dur, yere yat, yüzünü koru ve yuvarlan. Sunum için hızlandırılmış oyun sayaçları tıbbi doz, ppm veya güvenli kalış süresi değildir.');for(const [label,url] of [['CDC — CO zehirlenmesi','https://www.cdc.gov/carbon-monoxide/hcp/clinical-guidance/'],['USFA — Dur, yat, yuvarlan','https://www.usfa.fema.gov/gallery/pictographs/pictograph49.html']]){const a=add('a',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';a.style.display='block';}}$('s04Panel').hidden=false;Object.keys(keys).forEach(k=>keys[k]=0);anim('idle');
}
function s04Score(){return Math.max(0,(s04.seen?15:0)+(s04.role?15:0)+(s04.alarm?20:0)+(s04.exit?20:0)+(s04.done&&!s04.failed?30:0)-s04.violations.size*10);}
function s04Start(){if(shocked||movingObstacle||inspectMode||padVisibleMenu())return;if(s04.active){s04Report(s04.done?'result':s04.seen&&!s04.role?'choice':'order');return;}if(s01.active||s02.active||s03.active||!mainsOn||alarmOn||emergencyLatched||emergencyResetPending||remaining()!==4){if(confirm('S04 için temiz başlangıç? KKD ve yetki kartı korunur.')){saveScenarioGear();sessionStorage.setItem('bubbaStartS04','1');location.reload();}return;}s04.active=true;s04.response.visible=true;registerSolid(s04.response,true);alarmPoints.push(s04.responseAlarm);fireStations.push(s04.responseExt);s04.heat=.8;s04.agent=9;s04.zone.visible=true;s04.effects.visible=true;P.position.set(0,0,D+2.4);P.rotation.set(0,0,0);resetOrbit();$('s04Hud').hidden=false;$('s04Start').textContent='S04 / Rapor';s04Refresh();s04Report('order');}
function s04Refresh(){if(!s04.active)return;$('s04Status').textContent=s04.failed?'KRİTİK OLAY':s04.done?'TAHLİYE TAMAMLANDI':!s04.seen?'Sağ pano sırasına yaklaş; ACİL MÜDAHALE istasyonunu bul.':!s04.role?'Personel durumunu seç.':!s04.alarm?'ACİL MÜDAHALE istasyonunda alarmı çalıştır (L).':!s04.cut&&!s04.extinguished?'Güvenliyse enerjiyi kes (K); tahliye her zaman mümkündür.':s04.role==='trained'&&!s04.extinguished&&s04.stage<2?'İsteğe bağlı CO₂ müdahalesi veya tahliye.':'Alternatif acil çıkış → arka toplanma alanı.';$('s04State').textContent=(s04.extinguished?'YANGIN SÖNDÜRÜLDÜ':s04.stage>=3?'KRİTİK YAYILIM — TAHLİYE':s04.stage>=2?'YAYILMIŞ YANGIN — TAHLİYE':s04.stage===1?'BÜYÜYEN YANGIN':'BAŞLANGIÇ YANGINI')+' · '+(mainsOn?'ENERJİ AÇIK':'ENERJİ KESİK')+' · '+(alarmOn?'ALARM AÇIK':'ALARM KAPALI');$('s04Score').textContent=s04Score()+' / 100 · İhlal: '+s04.violations.size+' · '+s04.elapsed.toFixed(0)+' s · Yayılım: '+Math.min(100,Math.round(s04.age/S04_DEMO.critical*100))+'%'+(s04.carried?' · CO₂ '+Math.round(s04.agent/9*100)+'%':'');}
function s04Hint(){if(!s04.active||s04.done)return '';if(s04.burning)return 'F / □ — DUR, YERE YAT, YUVARLAN';if(!s04.role)return '';if(nearAlarmPoint()&&!alarmOn)return 'L / □ — Yangın alarmı';if(nearSafety(cutoffStation)&&mainsOn)return 'K / ↑ — Acil enerji kesme';if(nearFireStation()&&!s04.carried)return 'U / □ — CO₂ söndürücü al · I — İncele';if(nearestObstacle())return 'F / □ — Engeli taşı (tahliye gecikir) · E — Rapor';if(s04.burning)return 'F / □ — DUR, YERE YAT, YUVARLAN';if(s04.carried&&s04Distance()<7)return 'F / □ — '+(s04.spray?'Püskürtmeyi durdur':'Yangına dön ve müdahale et');if(P.position.z<-D-2.5)return 'TOPLANMA ALANI — Yeşil işarete ilerle';return '';}
function s04Warn(msg){s04.violations.add(msg);routeToast(msg);s04Refresh();}
function s04BlockReason(){
 if(s04.role!=='trained')return 'Eğitim ve görevlendirme gerekli.';
 if(!s04.carried?.safe)return 'Uygun CO₂ söndürücü alın (U).';
 if(!alarmOn)return 'Önce alarmı çalıştırın (L).';
 if(mainsOn)return 'Güvenli noktadan enerjiyi kesin (K).';
 if(s04.stage>=2)return 'Yangın yayıldı — müdahale etmeyin, tahliye edin.';
 if(s04.extinguished)return 'Yangın söndü — tahliye edin.';
 if(s04.agent<=0)return 'Söndürücü boş — tahliye edin.';
 if(s04.burning||s04.exposure>=S04_DEMO.breath)return 'Maruziyet tehlikeli — müdahaleyi bırakın.';
 if(s04Distance()<3)return 'Çok yakın — güvenli mesafeye geri çekilin.';
 if(s04Distance()>7)return 'Müdahale alanının dışındasınız (eğitim: 3–7 m).';
 if(P.position.x>s04.x-2.5)return 'Pano önündeki güvenli müdahale alanına geçin.';
 if(!s04Aim())return 'Yangına doğru dönün.';
 return '';
}
function s04Allowed(){return !s04BlockReason();}
function s04Aim(){const a=Math.atan2(s04.x-P.position.x,s04.z-P.position.z);return Math.cos(a-P.rotation.y)>.70;}
function s04Drop(){if(!s04.carried)return;s04.carried.unit.visible=true;s04.carried=null;s04.held.visible=false;s04.spray=0;}
function s04Fault(){if(s04.active&&!s04.done){s04.failed=true;s04.done=true;s04.violations.add('Kritik elektriksel olay');s04.spray=0;s04Close();s04Refresh();}}
function s04Fatal(cause){if(s04.done)return;s04.death=cause;s04.failed=true;s04.done=true;s04.spray=0;s04.roll=0;s04.violations.add(cause);s04Drop();Object.keys(keys).forEach(k=>keys[k]=0);anim('idle');s04.poseBounds=s04CapturePoseBounds();P.rotation.set(0,s04.rollYaw??P.rotation.y,Math.PI/2);s04GroundPose();for(const id of ['exitReport','fireInspection','envInspection','ppePanel','aidPanel','padSetupPanel'])$(id).hidden=true;s04Report('result');}
function s04Exposure(dt,t){
 const inside=Math.abs(P.position.x)<W&&Math.abs(P.position.z)<D;
 const burningRoom=!s04.extinguished;
 s04.smokeLoad=THREE.MathUtils.clamp(s04.smokeLoad+dt*(burningRoom?.12:-.025),0,1);
 if(inside&&s04.smokeLoad>.02)s04.exposure+=dt*Math.min(1,s04.smokeLoad+.4);
 if(burningRoom&&!s04.burning&&s04.roll<=0&&s04.sources.some(q=>q.level>.15&&Math.hypot(P.position.x-(q.x-.45),P.position.z-q.z)<(.55+.37*q.level+.25))){s04.burning=true;s04.spray=0;s04.violations.add('Alev teması — giysi tutuşması');routeToast('GİYSİ TUTUŞTU — KOŞMA! F / □: DUR, YAT, YUVARLAN.');}
 if(s04.burning){s04.burnTime+=dt;if(s04.roll>0){s04.roll=Math.max(0,s04.roll-dt);if(!s04.roll){s04.burning=false;s04.poseBounds=null;P.rotation.set(0,s04.rollYaw??P.rotation.y,0);P.position.y=0;delete s04.rollYaw;routeToast('Giysi alevi söndürüldü — güvenli tahliye ve tıbbi yardım.');}}if(s04.burnTime>=15){s04Fatal('Alev teması ve ağır termal yaralanma');return;}}
 if(s04.exposure>=S04_DEMO.collapse){s04Fatal('Duman solunması / CO zehirlenmesi (simülasyon)');return;}
 if(s04.exposure>=S04_DEMO.breath&&!s04.violations.has('Ağır duman maruziyeti — nefes darlığı')){s04.violations.add('Ağır duman maruziyeti — nefes darlığı');s04.spray=0;routeToast('NEFES DARLIĞI — DERHAL TEMİZ HAVAYA ÇIK!');}
}
// Conservative body envelope in local coordinates; keep its lowest point above floor.
function s04CapturePoseBounds(){
 const worker=P.userData.workerModel;if(!worker)return new THREE.Box3(V(-.5,0,-.4),V(.5,2.3,.4));
 const q=P.quaternion.clone(),pos=P.position.clone();P.quaternion.identity();P.position.set(0,0,0);P.updateMatrixWorld(true);
 worker.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update();});
 const bounds=new THREE.Box3().setFromObject(worker,true);
 P.quaternion.copy(q);P.position.copy(pos);P.updateMatrixWorld(true);
 return bounds.isEmpty()?new THREE.Box3(V(-.5,0,-.4),V(.5,2.3,.4)):bounds;
}
function s04GroundPose(){
 const fallen=s04.roll>0||!!s04.death;
 if(!fallen){P.position.y=.035;P.updateMatrixWorld(true);return;}
 if(!s04.poseBounds)s04.poseBounds=s04CapturePoseBounds();
 const rotated=s04.poseBounds.clone().applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(P.quaternion));
 P.position.y=-rotated.min.y+.045;P.updateMatrixWorld(true);
}
function s04BodyEffects(t){
 if(!s04.done&&!shocked){if(s04.roll>0){
  const yaw=new THREE.Quaternion().setFromAxisAngle(V(0,1,0),s04.rollYaw??0);
  const lay=new THREE.Quaternion().setFromAxisAngle(V(0,0,1),Math.PI/2);
  const spin=new THREE.Quaternion().setFromAxisAngle(V(0,1,0),(4-s04.roll)*Math.PI*2);
  P.quaternion.copy(yaw).multiply(lay).multiply(spin);s04GroundPose();
 }else if(s04.exposure>=S04_DEMO.breath){P.rotation.z=.12*Math.sin(t*5);P.rotation.x=.13+.05*Math.sin(t*7);s04GroundPose();}else{P.rotation.z=0;P.rotation.x=0;P.position.y=0;}}
 // Upright world-space flame follows the torso, never inherits a rolling/fallen root tilt.
 s04.bodyFire.visible=s04.burning;const v=s04.bodyVolume;
 if(s04.burning){P.updateMatrixWorld(true);const torso=P.localToWorld(s04.poseBounds?s04.poseBounds.getCenter(V(0,0,0)):V(0,1.15,0));const low=s04.roll>0||s04.failed;const h=low?.70:1.65;v.scale.set(low?1.35:.95,h,low?1.05:.85);v.position.set(torso.x,Math.max(h/2+.055,torso.y),torso.z);v.updateWorldMatrix(true,false);v.material.uniforms.invModelMatrix.value.copy(v.matrixWorld).invert();v.material.uniforms.scale.value.copy(v.scale);v.material.uniforms.time.value=t*1.6;}
 const w=$('s04SmokeWarning');w.hidden=!s04.seen||s04.done||(s04.extinguished&&s04.smokeLoad<.02&&!s04.burning);$('s04SmokeTitle').textContent=s04.burning?'GİYSİ TUTUŞTU — DUR, YAT, YUVARLAN':s04.exposure>=S04_DEMO.breath?'NEFES DARLIĞI — KRİTİK MARUZİYET':'KARBON MONOKSİT (CO) VE DUMAN RİSKİ';$('s04SmokeText').textContent=s04.burning?'F / □ — Yuvarlan. Alevlerden uzaklaş ve 112 bildir.':'Temiz havaya tahliye ol. Engel taşıma maruziyeti uzatır.';$('s04SmokeMeter').textContent='Maruziyet: '+Math.round(Math.min(100,s04.exposure/S04_DEMO.collapse*100))+'% (eğitim göstergesi)';$('s04SmokeBar').style.width=Math.min(100,s04.exposure/S04_DEMO.collapse*100)+'%';
}
function s04Tick(dt,t){if(!s04.active)return;
 const now=performance.now();const fireDt=s04.lastTick===undefined?0:Math.max(0,(now-s04.lastTick)/1000);s04.lastTick=now;
 if(!s04.done&&!shocked){if(!s04.seen&&s04Distance()<9&&!padVisibleMenu()&&!inspectMode&&$('padSetupPanel').hidden){s04.seen=true;s04.lastTick=now;s04Report('choice');}if(s04.seen){s04.elapsed+=fireDt;s04.alarm ||= alarmOn;s04.cut ||= !mainsOn;if(!s04.extinguished){

 if(s04.spray&&!s04Allowed()){s04.spray=0;routeToast('Müdahale durdu: '+s04BlockReason());}
 if(s04.spray){const applied=Math.min(fireDt,s04.agent);s04.age=Math.max(0,s04.age-applied*1.8);s04.agent=Math.max(0,s04.agent-applied);s04.heat=Math.max(0,s04.heat-applied*.48);if(s04.heat<=.001){s04.extinguished=true;s04.spray=0;routeToast('Yangın söndürüldü (simülasyon). Yeniden enerji vermeyin; tahliye edin.');}else if(!s04.agent){s04.spray=0;routeToast('Söndürücü boşaldı — tahliye edin.');}}
 else {s04.age+=fireDt;s04.heat=Math.min(2.0,s04.heat+fireDt*.045);}
 const next=s04.age>=S04_DEMO.critical?3:s04.age>=S04_DEMO.spread[0]?2:s04.age>=S04_DEMO.grow?1:0;
 if(!s04.extinguished&&next>s04.stage){s04.stage=next;if(next>=2){s04.spray=0;routeToast('Yangın komşu panolara yayıldı — derhal tahliye edin.');}else routeToast('Yangın büyüyor — güvenli müdahale veya tahliye.');}
 }s04Exposure(fireDt,t);if(!s04.done&&!s04.extinguished&&s04.sources.some(q=>q.level>.05&&Math.hypot(P.position.x-q.x,P.position.z-q.z)<2.5)&&!s04.violations.has('Yangın bölgesine tehlikeli yaklaşım.'))s04Warn('Yangın bölgesine tehlikeli yaklaşım.');if(P.position.z<-D-1.4&&(Math.abs(P.position.x-10)<2||(!remaining()&&Math.abs(P.position.x+10)<2)))s04.exit=true;if(!s04.done&&!s04.burning&&s04.exit&&Math.abs(P.position.x-10)<2.2&&Math.abs(P.position.z+D+5.8)<1.3){s04.done=true;s04Drop();s04Report('result');}}}
 s04RenderFire(dt,t);s04BodyEffects(t);
 s04Refresh();$('evacuationTime').textContent=s04.elapsed.toFixed(1)+' s';$('evacuationStatus').textContent=s04.done?'Tamamlandı':s04.exit?'Toplanma alanına ilerle':'Alternatif çıkışa ilerle';
}
function s04Build(){
 const cabinet=rowCabinets.filter(c=>c.position.x>0).sort((a,b)=>Math.abs(a.position.z-1)-Math.abs(b.position.z-1))[0];const bounds=cabinet?new THREE.Box3().setFromObject(cabinet):null;s04.x=bounds?bounds.min.x-.12:W-2;s04.z=cabinet?.position.z??1;
 s04.effects=new THREE.Group();scene.add(s04.effects);s04.effects.visible=false;
 s04MakeFire(cabinet);
 // S04-only emergency response pedestal, outside electrical cabinet approach clearance.
 const options=[V(s04.x-7,0,s04.z+2.2),V(s04.x-7,0,s04.z-2.2),V(s04.x-8,0,s04.z+1),V(s04.x-8,0,s04.z-1),V(s04.x-8.5,0,s04.z)];
 const spot=options.find(v=>!blocked(v.x,v.z)&&!blocked(v.x+.8,v.z)&&!blocked(v.x+.8,v.z+.6)&&!blocked(v.x-.8,v.z))||options[0];
 const station=new THREE.Group();station.position.copy(spot);scene.add(station);s04.response=station;
 mk(station,1.15,.12,.65,0x454b50,0,.06,0);mk(station,1.1,1.65,.30,0x53636a,0,.91,-.14);
 firePlate(station,['ACİL MÜDAHALE','ALARM / ENERJİ / CO₂'],1.07,.30,0,1.97,.04,'#a52324');
 mk(station,.30,.34,.10,0xb91c23,-.30,1.42,.06);const press=mk(station,.15,.10,.04,0xf5e6dd,-.30,1.40,.14);const mark=firePlate(station,['L — ALARM'],.43,.15,-.30,1.69,.05,'#a52324');const led=mk(station,.045,.045,.04,0xff3838,-.18,1.53,.13);led.material.emissive.set(0xff2418);led.material.emissiveIntensity=0;
 mk(station,.34,.34,.12,0xe4b92f,.29,1.42,.07);const stop=fireCylinder(station,.11,.11,.10,0xce2029,.29,1.42,.17);stop.rotation.x=Math.PI/2;firePlate(station,['K — ENERJİ KES'],.47,.15,.29,1.69,.05,'#a52324');
 const unit=extinguisher(station,.10,'CO₂');unit.position.x=.28;unit.position.z=.32;unit.scale.setScalar(.75);firePlate(station,['U — CO₂'],.46,.16,-.30,.78,.05,'#176542');
 const beacon=new THREE.PointLight(0xffb000,0,5,2);beacon.position.set(spot.x,2.15,spot.z);scene.add(beacon);
 s04.responseAlarm={x:spot.x,z:spot.z,box:station,press,mark,led,beacon,active:false,normal:V(0,0,1),center:V(spot.x,1.4,spot.z+.15)};
 s04.responseExt={x:spot.x,z:spot.z,safe:true,unit};station.visible=false;
 s04.bodyFire=new THREE.Group();scene.add(s04.bodyFire);s04.bodyFire.visible=false;
 const bu=THREE.UniformsUtils.clone(S04FireShader.uniforms);bu.fireTex.value=s04.fireTex;bu.color.value=new THREE.Color(0xffffff);bu.invModelMatrix.value=new THREE.Matrix4();bu.scale.value=new THREE.Vector3(1,1,1);bu.seed.value=19;bu.magnitude.value=1;
 s04.bodyVolume=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.ShaderMaterial({defines:S04FireShader.defines,uniforms:bu,vertexShader:S04FireShader.vertexShader,fragmentShader:S04FireShader.fragmentShader,transparent:true,depthWrite:false}));s04.bodyVolume.position.set(0,.95,0);s04.bodyVolume.scale.set(.95,1.95,.85);s04.bodyFire.add(s04.bodyVolume);

 s04.zone=new THREE.Group();scene.add(s04.zone);s04.zone.visible=false;mk(s04.zone,34,.03,5.0,0x434b50,0,-.015,-D-5.0);for(const x of [8,12])mk(s04.zone,.09,.015,2.5,0xe5e4cf,x,.015,-D-5.8);for(const z of [-D-4.55,-D-7.05])mk(s04.zone,4,.015,.09,0xe5e4cf,10,.015,z);mk(s04.zone,.10,2.3,.10,0x69737c,12,1.15,-D-6.8);firePlate(s04.zone,['TOPLANMA ALANI','ASSEMBLY POINT'],2,.65,12,2.0,-D-6.7,'#187d48');
 s04.held=new THREE.Group();P.add(s04.held);s04.held.position.set(.48,.4,.25);extinguisher(s04.held,0,'CO₂').scale.setScalar(.7);s04.held.visible=false;
 s04.jet=new THREE.Group();scene.add(s04.jet);s04.jet.visible=false;
 s04.cloud=Array.from({length:48},(_,i)=>{const m=new THREE.Sprite(new THREE.SpriteMaterial({map:s04.smokeTex,color:0xe8f1f3,transparent:true,opacity:0,depthWrite:false}));s04.jet.add(m);return m;});
 $('s04Start').onclick=s04Start;$('s04Close').onclick=s04Close;$('s04Reset').onclick=()=>{if(confirm('S04 baştan başlasın mı?')){saveScenarioGear();sessionStorage.setItem('bubbaStartS04','1');location.reload();}};
 window.addEventListener('keydown',e=>{if(!$('s04Panel').hidden){if(e.key==='Escape'&& !$('s04Close').hidden)s04Close();if(e.key!=='Tab'&&e.key!=='Enter'&&e.key!==' ')e.stopImmediatePropagation();return;}if(!s04.active||s04.done||e.repeat||shocked||inspectMode||padVisibleMenu())return;const k=e.key.toLowerCase();if(k==='f'&&s04.burning){e.stopImmediatePropagation();if(!s04.roll){s04.poseBounds=s04CapturePoseBounds();s04.roll=4;s04.rollYaw=P.rotation.y;s04.spray=0;Object.keys(keys).forEach(k=>keys[k]=0);routeToast('Dur, yere yat, yuvarlan — yüzünü koru.');}return;}if(k==='f'&&nearestObstacle()){e.stopImmediatePropagation();if(movingObstacle)return;s04.spray=0;s04Warn('Engelli acil çıkış: engel taşıma tahliyeyi geciktirir; yangın yayılabilir. Alternatif çıkış daha güvenlidir.');beginMove(nearestObstacle());return;}if(k==='u'&&nearFireStation()){e.stopImmediatePropagation();const station=nearFireStation();if(!s04.role||s04.role!=='trained'){s04Warn('Eğitimsiz / yetkisiz personel yangına müdahale etmemelidir.');return;}if(!station.safe){s04Warn('Su tipi / kontrolü gecikmiş söndürücü elektriksel tehlike için uygun değildir.');return;}if(s04.carried){s04Drop();routeToast('Söndürücü yerine bırakıldı.');return;}if(s04.stage>=2||s04.extinguished){routeToast('Müdahale gerekli veya güvenli değil — tahliye edin.');return;}s04.carried=station;station.unit.visible=false;s04.held.visible=true;routeToast('CO₂ söndürücü alındı. Güvenli koşullar sağlanırsa F ile müdahale.');return;}if(k==='f'&&s04.carried){e.stopImmediatePropagation();if(s04.spray>0){s04.spray=0;routeToast('Müdahale bırakıldı — tahliye edin.');return;}if(!s04Allowed()){routeToast(s04BlockReason());return;}s04.spray=1;routeToast('CO₂ püskürtülüyor — yangına dönük kalın. F ile durdur.');return;}if(k==='e'&&nearestObstacle()){e.stopImmediatePropagation();openExitReport();}},true);
}

function s04ParticleTexture(flame){
 const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),im=g.createImageData(128,128);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const u=(x-63.5)/63.5,v=1-y/127;
  const n=.55+.20*Math.sin(x*.16+y*.12)+.12*Math.sin(x*.37-y*.23)+.08*Math.sin(x*.72+y*.41);
  const w=.85*(1-v*.78),r=flame?Math.hypot((u-.10*Math.sin(v*11))/w,(v-.38)*1.48):Math.hypot(u,(y-63.5)/63.5);
  const a=Math.max(0,1-r);const i=(y*128+x)*4;
  im.data[i]=flame?255:255;im.data[i+1]=flame?Math.round(75+170*Math.min(1,a*1.8)):255;im.data[i+2]=flame?Math.round(12+175*Math.pow(a,2)):255;
  im.data[i+3]=Math.round(255*Math.min(1,a*a*2.2)*n*(flame?Math.min(1,v*12,(1-v)*12):1));
 }g.putImageData(im,0,0);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;return tex;
}
/**
 * @author mattatz / http://mattatz.github.io
 *
 * Ray tracing based real-time procedural volumetric fire shader.
 *
 * Based on 
 * Alfred et al. Real-Time procedural volumetric fire / http://dl.acm.org/citation.cfm?id=1230131
 * and 
 * webgl-noise / https://github.com/ashima/webgl-noise/blob/master/src/noise3D.glsl
 * and
 * primitive: blog | object space raymarching / https://github.com/ashima/webgl-noise/blob/master/src/noise3D.glsl
 */

const S04FireShader = {

    defines: {
        "ITERATIONS"    : "20",
        "OCTIVES"       : "3"
    },

    uniforms: {
        "fireTex"       : { type : "t",     value : null },
        "color"         : { type : "c",     value : null },
        "time"          : { type : "f",     value : 0.0 },
        "seed"          : { type : "f",     value : 0.0 },
        "invModelMatrix": { type : "m4",    value : null },
        "scale"         : { type : "v3",    value : null },

        "noiseScale"    : { type : "v4",    value : new THREE.Vector4(1, 2, 1, 0.3) },
        "magnitude"     : { type : "f",     value : 1.3 },
        "lacunarity"    : { type : "f",     value : 2.0 },
        "gain"          : { type : "f",     value : 0.5 }
    },

    vertexShader: [
        "varying vec3 vWorldPos;",
        "void main() {",
            "gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);",
            "vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;",
        "}"
    ].join("\n"),

    fragmentShader: [
        "uniform vec3 color;",
        "uniform float time;",
        "uniform float seed;",
        "uniform mat4 invModelMatrix;",
        "uniform vec3 scale;",

        "uniform vec4 noiseScale;",
        "uniform float magnitude;",
        "uniform float lacunarity;",
        "uniform float gain;",

        "uniform sampler2D fireTex;",

        "varying vec3 vWorldPos;",

        // GLSL simplex noise function by ashima / https://github.com/ashima/webgl-noise/blob/master/src/noise3D.glsl
        // -------- simplex noise
        "vec3 mod289(vec3 x) {",
            "return x - floor(x * (1.0 / 289.0)) * 289.0;",
        "}",

        "vec4 mod289(vec4 x) {",
            "return x - floor(x * (1.0 / 289.0)) * 289.0;",
        "}",

        "vec4 permute(vec4 x) {",
            "return mod289(((x * 34.0) + 1.0) * x);",
        "}",

        "vec4 taylorInvSqrt(vec4 r) {",
            "return 1.79284291400159 - 0.85373472095314 * r;",
        "}",

        "float snoise(vec3 v) {",
            "const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);",
            "const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);",

            // First corner
            "vec3 i  = floor(v + dot(v, C.yyy));",
            "vec3 x0 = v - i + dot(i, C.xxx);",

            // Other corners
            "vec3 g = step(x0.yzx, x0.xyz);",
            "vec3 l = 1.0 - g;",
            "vec3 i1 = min(g.xyz, l.zxy);",
            "vec3 i2 = max(g.xyz, l.zxy);",

            //   x0 = x0 - 0.0 + 0.0 * C.xxx;
            //   x1 = x0 - i1  + 1.0 * C.xxx;
            //   x2 = x0 - i2  + 2.0 * C.xxx;
            //   x3 = x0 - 1.0 + 3.0 * C.xxx;
            "vec3 x1 = x0 - i1 + C.xxx;",
            "vec3 x2 = x0 - i2 + C.yyy;", // 2.0*C.x = 1/3 = C.y
            "vec3 x3 = x0 - D.yyy;",      // -1.0+3.0*C.x = -0.5 = -D.y

            // Permutations
            "i = mod289(i); ",
            "vec4 p = permute(permute(permute( ",
                    "i.z + vec4(0.0, i1.z, i2.z, 1.0))",
                    "+ i.y + vec4(0.0, i1.y, i2.y, 1.0)) ",
                    "+ i.x + vec4(0.0, i1.x, i2.x, 1.0));",

            // Gradients: 7x7 points over a square, mapped onto an octahedron.
            // The ring size 17*17 = 289 is close to a multiple of 49 (49*6 = 294)
            "float n_ = 0.142857142857;", // 1.0/7.0
            "vec3  ns = n_ * D.wyz - D.xzx;",

            "vec4 j = p - 49.0 * floor(p * ns.z * ns.z);", //  mod(p,7*7)

            "vec4 x_ = floor(j * ns.z);",
            "vec4 y_ = floor(j - 7.0 * x_);", // mod(j,N)

            "vec4 x = x_ * ns.x + ns.yyyy;",
            "vec4 y = y_ * ns.x + ns.yyyy;",
            "vec4 h = 1.0 - abs(x) - abs(y);",

            "vec4 b0 = vec4(x.xy, y.xy);",
            "vec4 b1 = vec4(x.zw, y.zw);",

            //vec4 s0 = vec4(lessThan(b0,0.0))*2.0 - 1.0;
            //vec4 s1 = vec4(lessThan(b1,0.0))*2.0 - 1.0;
            "vec4 s0 = floor(b0) * 2.0 + 1.0;",
            "vec4 s1 = floor(b1) * 2.0 + 1.0;",
            "vec4 sh = -step(h, vec4(0.0));",

            "vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;",
            "vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;",

            "vec3 p0 = vec3(a0.xy, h.x);",
            "vec3 p1 = vec3(a0.zw, h.y);",
            "vec3 p2 = vec3(a1.xy, h.z);",
            "vec3 p3 = vec3(a1.zw, h.w);",

            //Normalise gradients
            "vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));",
            "p0 *= norm.x;",
            "p1 *= norm.y;",
            "p2 *= norm.z;",
            "p3 *= norm.w;",

            // Mix final noise value
            "vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);",
            "m = m * m;",
            "return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));",
        "}",
        // simplex noise --------

        "float turbulence(vec3 p) {",
            "float sum = 0.0;",
            "float freq = 1.0;",
            "float amp = 1.0;",
            
            "for(int i = 0; i < OCTIVES; i++) {",
                "sum += abs(snoise(p * freq)) * amp;",
                "freq *= lacunarity;",
                "amp *= gain;",
            "}",

            "return sum;",
        "}",

        "vec4 samplerFire (vec3 p, vec4 scale) {",
            "vec2 st = vec2(sqrt(dot(p.xz, p.xz)), p.y);",

            "if(st.x <= 0.0 || st.x >= 1.0 || st.y <= 0.0 || st.y >= 1.0) return vec4(0.0);",

            "p.y -= (seed + time) * scale.w;",
            "p *= scale.xyz;",

            "st.y += sqrt(st.y) * magnitude * turbulence(p);",

            "if(st.y <= 0.0 || st.y >= 1.0) return vec4(0.0);",
           
            "return texture2D(fireTex, st);",
        "}",

        "vec3 localize(vec3 p) {",
            "return (invModelMatrix * vec4(p, 1.0)).xyz;",
        "}",

        "void main() {",
            "vec3 rayPos = vWorldPos;",
            "vec3 rayDir = normalize(rayPos - cameraPosition);",
            "float rayLen = 0.0288 * length(scale.xyz);",

            "vec4 col = vec4(0.0);",

            "for(int i = 0; i < ITERATIONS; i++) {",
                "rayPos += rayDir * rayLen;",

                "vec3 lp = localize(rayPos);",

                "lp.y += 0.5;",
                "lp.xz *= 2.0;",
                "col += samplerFire(lp, noiseScale);",
            "}",

            "col.a = clamp(col.r, 0.0, 1.0);",

            "gl_FragColor = vec4(col.rgb / max(col.a, 0.001), col.a);",
        "}",

	].join("\n")

};

function s04MakeFire(cabinet){
 s04.smokeTex=s04ParticleTexture(false);
 s04.fireTex=new THREE.TextureLoader().load('assets/vfx/Fire.png');s04.fireTex.minFilter=s04.fireTex.magFilter=THREE.LinearFilter;s04.fireTex.wrapS=s04.fireTex.wrapT=THREE.ClampToEdgeWrapping;
 // Smoke sheet supplied separately by the user; retain procedural fallback while loading.
 s04.smokeFrames=[];new THREE.ImageLoader().load('assets/vfx/black_smoke_billow.png',img=>{for(let i=0;i<64;i++){const c=document.createElement('canvas');c.width=c.height=128;c.getContext('2d').drawImage(img,(i%8)*256,Math.floor(i/8)*256,256,256,0,0,128,128);const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;s04.smokeFrames.push(tex);}},undefined,()=>{});
 const near=rowCabinets.filter(c=>c!==cabinet&&c.position.x>0).sort((a,b)=>Math.abs(a.position.z-s04.z)-Math.abs(b.position.z-s04.z));
 s04.sources=[cabinet,...near.slice(0,3)].map((c,j)=>{
  const b=c?new THREE.Box3().setFromObject(c):null,q={x:b?b.min.x-.20:s04.x,z:c?c.position.z:s04.z,level:0,flames:[],smoke:[],embers:[]};
  const u=THREE.UniformsUtils.clone(S04FireShader.uniforms);u.fireTex.value=s04.fireTex;u.color.value=new THREE.Color(0xffffff);u.invModelMatrix.value=new THREE.Matrix4();u.scale.value=new THREE.Vector3(1,1,1);u.seed.value=j*7.13;u.magnitude.value=1.0;
  q.volume=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.ShaderMaterial({defines:S04FireShader.defines,uniforms:u,vertexShader:S04FireShader.vertexShader,fragmentShader:S04FireShader.fragmentShader,transparent:true,depthWrite:false,depthTest:true}));q.volume.visible=false;s04.effects.add(q.volume);
  for(let i=0;i<10;i++){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:s04.smokeTex,color:0x34302e,transparent:true,depthWrite:false}));s04.effects.add(m);q.smoke.push(m);}
  for(let i=0;i<12;i++){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:s04.smokeTex,color:0xffa64c,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));s04.effects.add(m);q.embers.push(m);}
  q.light=new THREE.PointLight(0xff6b17,0,7,2);q.light.position.set(q.x-.65,1.7,q.z);s04.effects.add(q.light);return q;
 });
}
function s04RenderFire(dt,t){
 for(const [j,q] of s04.sources.entries()){
  const goal=s04.extinguished?0:j===0?s04.heat:j>0&&s04.age>=S04_DEMO.spread[j-1]?Math.min(2.1,.8+(s04.age-S04_DEMO.spread[j-1])*.19):0;
  q.level=THREE.MathUtils.damp(q.level,goal,3,dt);const h=q.level;
  const vol=q.volume;vol.visible=h>.015;const height=.65+2.0*h;vol.scale.set(.65+.65*h,height,.75+.85*h);vol.position.set(q.x-.45,.48+height/2,q.z);vol.updateMatrixWorld(true);const u=vol.material.uniforms;u.invModelMatrix.value.copy(vol.matrixWorld).invert();u.scale.value.copy(vol.scale);u.time.value=t*1.65;
  for(const [i,m] of q.smoke.entries()){
   const f=(t*.20+i*.618)%1;m.visible=h>.015;m.position.set(q.x-.22-f*1.35,1.7+f*2.8,q.z+Math.sin(i*4+t*.65)*(.25+f*.8));m.scale.setScalar((.65+f*1.9)*(.65+h*.6));m.material.opacity=Math.min(.7,h*.55)*Math.sin(Math.PI*f);if(s04.smokeFrames.length===64){m.material.map=s04.smokeFrames[Math.floor(t*24+i*11)%64];m.material.color.setHex(0xffffff);}
  }
  for(const [i,m] of q.embers.entries()){const f=(t*.8+i*.618)%1;m.visible=h>.1;m.position.set(q.x-.2-f*.5,.75+f*2.4,q.z+Math.sin(i*7+t)*.55);m.scale.setScalar(.035+(1-f)*.05);m.material.opacity=(1-f)*Math.min(1,h);}
  q.light.intensity=h*(4.5+1.6*Math.sin(t*19+j)+.8*Math.sin(t*31));
 }
 s04.jet.visible=!!s04.spray&&!s04.done;
 if(s04.jet.visible){
  P.updateMatrixWorld(true);const a=P.localToWorld(V(.48,1.05,.45)),b=V(s04.x-.12,.65,s04.z),d=b.clone().sub(a),side=V(d.z,0,-d.x).normalize();
  for(const [i,m] of s04.cloud.entries()){const f=(t*2.2+i*.618)%1,theta=i*2.399+t*2,spread=.07+f*.64;m.position.copy(a).addScaledVector(d,f).addScaledVector(side,Math.sin(theta)*spread);m.position.y+=Math.cos(theta)*spread;m.scale.setScalar(.14+f*.95);m.material.opacity=.67*Math.sin(Math.PI*f);}
 }
}
