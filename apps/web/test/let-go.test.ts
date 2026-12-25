import * as THREE from 'three';
import { expect, test } from 'vitest';
import { letGo } from '../src/view/let-go.ts';

test('leaving a battle gives back every piece of the ground, and groups are no trouble', () => {
  const gone: string[] = [];
  const mesh = (name: string) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial());
    m.geometry.addEventListener('dispose', () => gone.push(name));
    m.material.addEventListener('dispose', () => gone.push(`${name} paint`));
    return m;
  };
  const land = new THREE.Group();
  land.add(new THREE.Group().add(mesh('piece 1'), mesh('piece 2')), mesh('water'));
  letGo(land);
  expect(gone.sort()).toEqual(
    ['piece 1', 'piece 1 paint', 'piece 2', 'piece 2 paint', 'water', 'water paint'].sort(),
  );
});
