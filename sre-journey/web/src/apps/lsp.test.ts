import { describe, expect, it } from 'vitest';
import { lspDe } from './lsp';

describe('lspDe', () => {
  it('só Go tem servidor de linguagem por enquanto', () => {
    expect(lspDe('/root/site/main.go')).toBe('go');
    expect(lspDe('/root/x.GO')).toBe('go');
    expect(lspDe('/root/web.yaml')).toBeNull();
  });
});
