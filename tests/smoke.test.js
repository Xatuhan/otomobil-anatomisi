import { describe, it, expect } from 'vitest';
import { REVISION } from 'three';

describe('araç zinciri', () => {
  it('three yüklenir', () => {
    expect(Number(REVISION)).toBeGreaterThan(150);
  });
});
