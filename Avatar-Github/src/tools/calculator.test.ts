/// <reference types="bun" />
import { describe, expect, test } from 'bun:test';
import { calculate, normalize, surdForm } from './calculator';

const dec = (e: string, mode: 'deg' | 'rad' = 'deg', ans = 0) => calculate(e, mode, ans).decimal;

describe('calculator', () => {
  test('order of operations and calculator symbols', () => {
    expect(dec('2 + 3 × 4')).toBe('14');
    expect(dec('(2 + 3) × 4')).toBe('20');
    expect(dec('10 ÷ 4 − 1')).toBe('1.5');
    expect(dec('2^10')).toBe('1024');
    expect(dec('3²')).toBe('9');
    expect(dec('√16 + √(9)')).toBe('7');
    expect(dec('5!')).toBe('120');
  });

  test('degrees and radians', () => {
    expect(dec('sin(30)')).toBe('0.5');
    expect(dec('cos(90)')).toBe('0');
    expect(dec('sin(180)')).toBe('0');
    expect(dec('asin(0.5)')).toBe('30');
    expect(dec('sin(pi/6)', 'rad')).toBe('0.5');
    expect(dec('cos(π)', 'rad')).toBe('-1');
    expect(() => calculate('tan(90)')).toThrow('undefined');
  });

  test('logs: log is base 10, ln is natural', () => {
    expect(dec('log(1000)')).toBe('3');
    expect(dec('ln(e)')).toBe('1');
    expect(dec('ln(e^2) + log(100)')).toBe('4');
  });

  test('combinations, permutations and Ans', () => {
    expect(dec('nCr(5, 2)')).toBe('10');
    expect(dec('nPr(5, 2)')).toBe('20');
    expect(dec('ans × 2', 'deg', 21)).toBe('42');
  });

  test('constants', () => {
    expect(dec('g')).toBe('9.80665');
    expect(dec('NA')).toBe('6.02214076e+23');
  });

  test('exact fractions and roots beside the decimal', () => {
    expect(calculate('1/2 + 1/3').exact).toBe('5/6');
    expect(calculate('1/2 + 1/3').decimal).toBe('0.833333333333');
    expect(calculate('√8').exact).toBe('2√2');
    expect(calculate('√12 / 2').exact).toBe('√3');
    expect(calculate('√(45)/2').exact).toBe('3√5/2');
    expect(calculate('2 + 2').exact).toBeUndefined();
    expect(calculate('sin(30)').exact).toBeUndefined();
    expect(surdForm(Math.PI)).toBeUndefined();
  });

  test('readable errors', () => {
    expect(() => calculate('')).toThrow('Type an expression');
    expect(() => calculate('2 +')).toThrow();
    expect(() => calculate('foo + 1')).toThrow('Unknown name: foo');
    expect(() => calculate('1/0')).toThrow('too large');
    expect(() => calculate('sqrt(-1)')).toThrow('complex');
  });

  test('normalize keeps ln and log apart', () => {
    expect(normalize('ln(2) + log(2)')).toBe('log(2) + log10(2)');
  });
});
