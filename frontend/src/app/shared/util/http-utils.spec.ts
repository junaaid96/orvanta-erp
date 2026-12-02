import { describe, expect, it } from 'vitest';
import { toParams } from '../../core/api/http-utils';

describe('toParams', () => {
  it('drops empty values and stringifies the rest', () => {
    const p = toParams({ q: '', page: 0, lowStock: true, categoryId: null, status: undefined, sort: 'name' });
    expect(p.keys().sort()).toEqual(['lowStock', 'page', 'sort']);
    expect(p.get('page')).toBe('0');
    expect(p.get('lowStock')).toBe('true');
  });
});
