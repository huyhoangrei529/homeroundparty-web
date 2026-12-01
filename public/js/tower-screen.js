import * as THREE from '/vendor/three.module.js';
import {mergeGeometries} from '/vendor-addons/utils/BufferGeometryUtils.js';

// The anchor is just behind the display glass. +Z faces the plaza;
// the mast and the mounting hardware are on the negative-Z side.
export function makeTowerScreenCabinet(width, height, mastDistance) {
  const cabinet = new THREE.Group();
  const rim = 0.075;
  const outerWidth = width + 2 * rim;
  const outerHeight = height + 2 * rim;
  const shell = new THREE.MeshStandardMaterial({color: 0x394650, metalness: 0.45, roughness: 0.58});
  const graphite = new THREE.MeshStandardMaterial({color: 0x20272c, metalness: 0.36, roughness: 0.52});
  const steel = new THREE.MeshStandardMaterial({color: 0x939fa5, metalness: 0.52, roughness: 0.45});
  const parts = [];

  function box(x, y, z, w, h, d) {
    parts.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  }
  function beam(start, end, thickness) {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const direction = b.clone().sub(a);
    const geometry = new THREE.BoxGeometry(thickness, thickness, direction.length());
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1), direction.normalize()
    ));
    geometry.translate(...a.lerp(b, 0.5).toArray());
    parts.push(geometry);
  }
  function finish(name, material) {
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    cabinet.add(mesh);
    for (const part of parts) part.dispose();
    parts.length = 0;
  }

  // A stepped, closed enclosure leaves room for its neighbours at the four corners.
  // The active box extends from +0.01 down to this rear cover.
  // Only its +Z polygon group receives the per-face display material.
  box(0, 0, -0.335, width - 0.22, height - 0.12, 0.19);
  finish('LED enclosure', shell);

  for (const sign of [-1, 1]) {
    box(sign * (width + rim) / 2, 0, 0.012, rim, height, 0.024);
    box(0, sign * (height + rim) / 2, 0.012, outerWidth, rim, 0.024);
    // Rear service covers and raised cooling fins.
    box(sign * width / 4, 0, -0.45, width * 0.43, height * 0.79, 0.04);
    for (let i = 0; i < 5; i++) {
      box(sign * width / 4, height * 0.27 - i * 0.11, -0.49, 0.94, 0.045, 0.04);
    }
  }
  finish('Front bezel and rear service covers', graphite);

  // Inset the continuous light into the front of the existing bezel.
  const ledWidth = .024, ledOffset = rim / 2;
  for (const sign of [-1, 1]) {
    box(sign * (width / 2 + ledOffset), 0, .025, ledWidth, height + rim - ledWidth, .012);
    box(0, sign * (height / 2 + ledOffset), .025, width + rim + ledWidth, ledWidth, .012);
  }
  finish('Perimeter LEDs', new THREE.MeshStandardMaterial({
    color: 0xb7f6ff, emissive: 0x61dbff, emissiveIntensity: 1.7, roughness: .36
  }));

  // A folded aluminium perimeter protects the gasket and the cabinet edges.
  const lip = 0.035;
  for (const sign of [-1, 1]) {
    box(sign * (outerWidth + lip) / 2, 0, -0.09, lip, outerHeight, 0.20);
    box(0, sign * (outerHeight + lip) / 2, -0.09, outerWidth + 2 * lip, lip, 0.20);
  }
  // Vertical chassis channels, bolting plates and a triangulated load path
  // from each side of the cabinet to the central mast.
  for (const sign of [-1, 1]) {
    const x = sign * width * 0.27;
    box(x, 0, -0.53, 0.13, height * 0.86, 0.12);
    for (const y of [-height * 0.29, height * 0.29]) {
      box(x, y, -0.615, 0.34, 0.34, 0.07);
      beam([sign * 0.36, y, -mastDistance + 0.55], [x, y, -0.64], 0.15);
    }
    beam([sign * 0.36, -height * 0.29, -mastDistance + 0.55],
      [x, height * 0.29, -0.64], 0.12);
  }
  finish('Perimeter frame, chassis rails and mast brackets', steel);
  const geometry = new THREE.BoxGeometry(width, height, 0.25);
  geometry.translate(0, 0, -0.125);
  for (const group of geometry.groups) group.materialIndex = group.materialIndex === 4 ? 1 : 0;
  const block = new THREE.Mesh(geometry, shell);
  block.name = 'LED display block';
  block.position.z = 0.01;
  cabinet.add(block);
  return cabinet;
}
