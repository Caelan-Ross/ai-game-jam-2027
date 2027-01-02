import { expect, it } from 'vitest';
import { MotionResolution } from '../../src/render/post/resolution';

const hd = 1280*720, qhd = 2560*1440;

it('retains native detail on a fast GPU and ignores isolated shader or swap stalls', () => {
  const resolution = new MotionResolution(qhd,false,false);
  for (let frame = 0; frame < 120; frame++) {
    expect(resolution.scale(frame%14 ? 1/60 : 0.1,false)).toBe(1);
  }
  expect(resolution.needsRefinement).toBe(false);
});

it('adapts after a sustained slow pan and refines the stationary frame once', () => {
  const resolution = new MotionResolution(qhd,false,false);
  for (let i = 0; i < 17; i++) expect(resolution.scale(1/20,false)).toBe(1);
  const moving = resolution.scale(1/20,false);
  expect(moving).toBeLessThan(0.7);
  expect(resolution.needsRefinement).toBe(true);
  expect(resolution.scale(1/20,true)).toBe(1);
  expect(resolution.needsRefinement).toBe(false);
  expect(resolution.scale(1/60,false)).toBe(moving);
  for (let i = 0; i < 57; i++) resolution.scale(1/20,false);
  expect(resolution.scale(1/20,false)).toBeCloseTo(1152/2560);
});

it('preserves full 720p on hardware and allows a native override on any renderer', () => {
  for (const controller of [new MotionResolution(hd,false,false),
    new MotionResolution(qhd,true,true), new MotionResolution(qhd,false,true)]) {
    for (let i = 0; i < 40; i++) expect(controller.scale(0.05,false)).toBe(1);
  }
  const fallback = new MotionResolution(hd,true,false);
  expect(fallback.scale(0.1,false)).toBeCloseTo(512/1280);
  expect(fallback.scale(0.1,true)).toBe(1);
});
