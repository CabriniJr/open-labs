import { describe, expect, it } from 'vitest';
import { linhaDoEmissor } from './certificado';
describe('certificado', () => {
  it('o emissor cabe numa linha sem preposição pendurada', () => {
    expect(linhaDoEmissor('Instituto Pinguim de Plantão')).toBe('Instituto Pinguim');
    expect(linhaDoEmissor('Academia')).toBe('Academia');
  });
});
