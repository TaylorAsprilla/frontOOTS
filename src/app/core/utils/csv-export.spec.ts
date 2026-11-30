import { csvCell, toCsv } from './csv-export';

describe('csv-export', () => {
  it('escapes separators, quotes and line breaks', () => {
    expect(csvCell('Ana; Pérez')).toBe('"Ana; Pérez"');
    expect(csvCell('dijo "hola"')).toBe('"dijo ""hola"""');
    expect(csvCell('línea 1\nlínea 2')).toBe('"línea 1\nlínea 2"');
    expect(csvCell('simple')).toBe('simple');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(0)).toBe('0');
  });

  it('neutralizes text that Excel would run as a formula', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell('+573001234567')).toBe("'+573001234567");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('-1+1')).toBe("'-1+1");
    // Los números reales no se alteran
    expect(csvCell(-5)).toBe('-5');
  });

  it('builds one line per row with a header', () => {
    const csv = toCsv(
      [
        { name: 'Ana', cases: 2 },
        { name: 'Luis; G', cases: 0 },
      ],
      [
        { header: 'Nombre', value: (r) => r.name },
        { header: 'Casos', value: (r) => r.cases },
      ],
    );
    expect(csv).toBe('Nombre;Casos\r\nAna;2\r\n"Luis; G";0');
  });
});
