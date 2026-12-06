import { describe, expect, it } from 'vitest';
import { parseStoredName } from '../src/ui/nameStore';

describe('stored player name', () => {
  it('reads the JSON format Settings saves', () => {
    expect(parseStoredName('"Nicole"')).toBe('Nicole');
  });

  it('reads plain text saved by the friend screen before 1.20', () => {
    expect(parseStoredName('Nicole')).toBe('Nicole');
    expect(parseStoredName('Grandma Jo')).toBe('Grandma Jo');
  });

  it('keeps plain-text names that happen to look like JSON', () => {
    expect(parseStoredName('123')).toBe('123');
    expect(parseStoredName('true')).toBe('true');
    expect(parseStoredName('null')).toBe('null');
  });

  it('is empty when nothing is saved', () => {
    expect(parseStoredName(null)).toBe('');
  });
});
