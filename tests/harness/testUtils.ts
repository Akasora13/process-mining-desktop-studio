/**
 * Test Utilities and Assertion Library for Process Mining Studio E2E Tests
 */

export interface TestResult {
  name: string;
  suite: string;
  passed: boolean;
  error?: string;
  durationMs: number;
}

export class TestRegistry {
  private static tests: { suite: string; name: string; fn: () => void | Promise<void> }[] = [];

  public static register(suite: string, name: string, fn: () => void | Promise<void>) {
    this.tests.push({ suite, name, fn });
  }

  public static getTests() {
    return this.tests;
  }

  public static clear() {
    this.tests = [];
  }
}

export function test(suite: string, name: string, fn: () => void | Promise<void>) {
  TestRegistry.register(suite, name, fn);
}

export function assert(condition: boolean, message?: string) {
  if (!condition) {
    throw new Error(message || 'Assertion failed');
  }
}

export function assertEqual<T>(actual: T, expected: T, message?: string) {
  const actualStr = JSON.stringify(actual);
  const expectedStr = JSON.stringify(expected);
  if (actualStr !== expectedStr) {
    throw new Error(`${message ? message + ': ' : ''}Expected ${expectedStr}, got ${actualStr}`);
  }
}

export function assertRoughlyEqual(actual: number, expected: number, tolerance = 0.001, message?: string) {
  if (Math.abs(actual - expected) > tolerance) {
    throw new Error(`${message ? message + ': ' : ''}Expected ${actual} to be roughly equal to ${expected} (tolerance: ${tolerance})`);
  }
}

export function assertThrows(fn: () => void, expectedErrorMsgSubstr?: string) {
  let threw = false;
  try {
    fn();
  } catch (err: any) {
    threw = true;
    if (expectedErrorMsgSubstr && !err.message.includes(expectedErrorMsgSubstr)) {
      throw new Error(`Expected error containing "${expectedErrorMsgSubstr}", but got "${err.message}"`);
    }
  }
  if (!threw) {
    throw new Error('Expected function to throw, but it did not');
  }
}

export async function assertThrowsAsync(fn: () => Promise<void>, expectedErrorMsgSubstr?: string) {
  let threw = false;
  try {
    await fn();
  } catch (err: any) {
    threw = true;
    if (expectedErrorMsgSubstr && !err.message.includes(expectedErrorMsgSubstr)) {
      throw new Error(`Expected error containing "${expectedErrorMsgSubstr}", but got "${err.message}"`);
    }
  }
  if (!threw) {
    throw new Error('Expected async function to throw, but it did not');
  }
}
