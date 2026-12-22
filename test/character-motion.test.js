import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildPlayerCharacter, CUTLASS_SWING } from '../client/player-character.js';
import { buildMermaid } from '../client/mermaid.js';
import { makePalette } from '../client/models.js';
import { orientSlash, SLASH_ARC } from '../client/world.js';
import { navigatorAsset } from './helpers/navigator.js';

// Both pirates, on land and in the reef, have to move alike: these run the shipped rigs.
const palette = makePalette();
const assets = { male: await navigatorAsset(), female: await navigatorAsset('navigator-female.glb') };
const variants = Object.keys(assets).flatMap(character => [
  { name: `${character} pirate`, character, build: buildPlayerCharacter, mode: 'ground' },
  { name: `${character} mermaid`, character, build: buildMermaid, mode: 'swimming' },
]);
const make = ({ build, character }) => build(palette, '#55c9ba', { character, asset: assets[character] });
const at = (model, name) => {
  model.group.updateMatrixWorld(true);
  return model.group.getObjectByName(name).getWorldPosition(new THREE.Vector3());
};

test('a loaded character is on screen at once, with no procedural stand-in', () => {
  for (const variant of variants) {
    const model = make(variant);
    assert.ok(model.group.getObjectByName('SkywakeNavigator'), `${variant.name} is attached synchronously`);
    assert.equal(model.group.getObjectByName('face-hair-and-tricorn'), undefined, `${variant.name} never builds the stand-in`);
    model.dispose();
  }
});

test('the ready event still reaches listeners added after a synchronous attach', async () => {
  const model = buildPlayerCharacter(palette, '#55c9ba', { character: 'female', asset: assets.female });
  let heard = null;
  model.group.addEventListener('character-ready', event => { heard = event.character; });
  await Promise.resolve();
  assert.equal(heard, 'female');
  model.dispose();
});

test('a cutlass swing draws the blade, cuts right to left in front and puts it away', () => {
  for (const variant of variants) {
    const model = make(variant), twin = make(variant), player = { mode: variant.mode, weapon: 'scatter', pitch: 0 }, dt = 1 / 60;
    let time = 0;
    const step = () => { time += dt; for (const each of [model, twin]) each.animate(time, 0, player, { dt, elapsed: time }); };
    for (let i = 0; i < 20; i++) step();
    const { cutlass } = model.debug;
    assert.equal(cutlass.visible, false, `${variant.name} carries no loose blade`);
    model.melee();
    const path = [], tips = [];
    for (let i = 0; i < Math.ceil(CUTLASS_SWING / dt) + 2; i++) {
      step();
      const hand = at(model, 'RightHand');
      if (!cutlass.visible) continue;
      path.push(hand);
      tips.push(cutlass.localToWorld(new THREE.Vector3(0, .8, 0)));
      assert.ok(cutlass.getWorldPosition(new THREE.Vector3()).distanceTo(hand) < .30, `${variant.name} keeps the hilt in hand`);
    }
    assert.ok(path.length >= 8, `${variant.name} shows the blade for ${path.length} frames`);
    assert.ok(tips[0].x - tips.at(-1).x > 1, `${variant.name} cuts from right to left`);
    assert.ok(Math.min(...tips.map(tip => tip.z)) < -.9, `${variant.name} reaches in front`);
    assert.equal(cutlass.visible, false, `${variant.name} puts the blade away`);
    // An undisturbed twin shares the idle breathing, so any gap would be left over from the swing.
    assert.ok(at(model, 'RightHand').distanceTo(at(twin, 'RightHand')) < .001, `${variant.name} returns to the gun`);
    model.dispose(); twin.dispose();
  }
});

test('being knocked down or gliding cancels a swing', () => {
  for (const [character, change] of [['male', { knockedUntil: 100 }], ['female', { knockedUntil: 100 }], ['male', { mode: 'gliding' }], ['female', { mode: 'gliding' }]]) {
    const model = buildPlayerCharacter(palette, '#55c9ba', { character, asset: assets[character] });
    const player = { mode: 'ground', weapon: 'flintlock', pitch: 0 }, dt = 1 / 60;
    model.animate(0, 0, player, { dt, elapsed: 0 });
    model.melee();
    for (let i = 1; i <= 8; i++) model.animate(i * dt, 0, player, { dt, elapsed: i * dt });
    assert.equal(model.debug.cutlass.visible, true);
    for (let i = 9; i <= 11; i++) model.animate(i * dt, 0, { ...player, ...change }, { dt, elapsed: i * dt });
    assert.equal(model.debug.cutlass.visible, false, `${character} drops the swing for ${Object.keys(change)[0]}`);
    model.dispose();
  }
});

test('the slash arc sweeps right to left in front of the pirate at every heading', () => {
  const slash = new THREE.Object3D(), middle = new THREE.Vector3(Math.cos(SLASH_ARC / 2), Math.sin(SLASH_ARC / 2), 0);
  for (let step = 0; step < 12; step++) {
    const yaw = step / 12 * Math.PI * 2 - Math.PI;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const centre = sweep => { orientSlash(slash, yaw, sweep).updateMatrixWorld(true); return middle.clone().applyMatrix4(slash.matrixWorld); };
    const [start, half, end] = [0, .5, 1].map(centre);
    assert.ok(half.dot(forward) > .99, `yaw ${yaw.toFixed(2)} is centred ahead`);
    assert.ok(start.dot(right) > .8 && end.dot(right) < -.8, `yaw ${yaw.toFixed(2)} runs right to left`);
    for (const point of [start, half, end]) assert.ok(Math.abs(point.y) < 1e-6, 'the arc stays level');
  }
});

test('mermaid bodies end in one level hem without touching the shared asset', () => {
  for (const character of ['male', 'female']) {
    let shared; assets[character].scene.traverse(node => { if (node.isSkinnedMesh) shared = node; });
    const before = shared.geometry.attributes.position.array.slice(), model = make({ build: buildMermaid, character });
    let mesh; model.debug.root.traverse(node => { if (node.isSkinnedMesh) mesh = node; });
    // Measured in the asset's rest pose, where the cut is made.
    assets[character].scene.updateMatrixWorld(true);
    const joint = mesh.skeleton.bones.findIndex(bone => bone.name === 'Hips'), restHips = shared.skeleton.bones[joint];
    const toRest = restHips.matrixWorld.clone().multiply(mesh.skeleton.boneInverses[joint]).multiply(mesh.bindMatrix);
    const hips = restHips.getWorldPosition(new THREE.Vector3()).y, point = new THREE.Vector3();
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    let lowest = Infinity, onHem = 0;
    for (const vertex of new Set(mesh.geometry.index.array)) {
      let arm = 0;
      for (let c = 0; c < 4; c++) {
        const name = mesh.skeleton.bones[skinIndex.getComponent(vertex, c)].name, weight = skinWeight.getComponent(vertex, c);
        if (/Arm|Hand|grip/.test(name)) arm += weight;
        assert.ok(!(weight > 0 && /UpLeg|Leg|Foot|Toe/.test(name)), `${character} hem follows no leg bone`);
      }
      if (arm > .5) continue;
      const drop = hips - point.fromBufferAttribute(position, vertex).applyMatrix4(toRest).y;
      lowest = Math.min(lowest, -drop);
      if (Math.abs(drop - .12) < 1e-4) onHem++;
    }
    assert.ok(Math.abs(lowest + .12) < 1e-4, `${character} body ends ${(-lowest).toFixed(4)} m below the hips`);
    assert.ok(onHem > 60, `${character} has a complete hem edge (${onHem} vertices)`);
    assert.deepEqual(shared.geometry.attributes.position.array, before, `${character} land body is untouched`);
    model.dispose();
  }
});

test('a surging swimmer looks ahead rather than at the seabed', () => {
  for (const character of ['male', 'female']) {
    const model = make({ build: buildMermaid, character }), dt = 1 / 30;
    const facing = () => {
      const head = at(model, 'Head'), front = at(model, 'headfront');
      return front.sub(head).normalize().y;
    };
    for (let i = 0; i < 60; i++) model.animate(i * dt, 0, { mode: 'swimming', weapon: 'flintlock', pitch: 0 }, { dt, elapsed: i * dt });
    const idle = facing(), body = () => at(model, 'neck').sub(at(model, 'Hips')).normalize().y, upright = body();
    for (let i = 60; i < 150; i++) model.animate(i * dt, 11, { mode: 'swimming', weapon: 'flintlock', pitch: 0 }, { dt, elapsed: i * dt });
    const headDrop = Math.asin(idle) - Math.asin(facing()), bodyDrop = Math.asin(upright) - Math.asin(body());
    assert.ok(bodyDrop > .4, `${character} leans into the sprint`);
    assert.ok(headDrop < bodyDrop * .6, `${character} head drops ${headDrop.toFixed(2)} rad against ${bodyDrop.toFixed(2)} of lean`);
    model.dispose();
  }
});
