import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReportFileFormat } from '@/report-files/domain/report-document';
import { ExportProblemReportQueryDto } from './export-problem-report-query.dto';

const toQuery = (query: Record<string, unknown>) =>
  plainToInstance(ExportProblemReportQueryDto, query);

const validateQuery = (query: Record<string, unknown>) =>
  validate(toQuery(query), { whitelist: true, forbidNonWhitelisted: true });

describe('ExportProblemReportQueryDto', () => {
  it('leaves optional flags undefined when only the format is given', () => {
    const instance = toQuery({ formato: 'PDF' });
    expect({ ...instance }).toEqual({ formato: ReportFileFormat.PDF });
  });

  it('accepts a query with only the format', async () => {
    expect(await validateQuery({ formato: 'PDF' })).toEqual([]);
  });

  it.each([
    ['true', true],
    [true, true],
    ['1', true],
    ['false', false],
    [false, false],
    ['0', false],
    ['null', false],
    [null, false],
  ])('transforms %p to boolean %p for boolean query flags', async (input, expected) => {
    const query = {
      formato: 'PDF',
      ocultarNomes: input,
      ocultarNome: input,
      mostrarPendencias: input,
      mostrarFeedback: input,
      mostrarMarcacoes: input,
    };
    const instance = toQuery(query);
    expect({
      ocultarNomes: instance.ocultarNomes,
      ocultarNome: instance.ocultarNome,
      mostrarPendencias: instance.mostrarPendencias,
      mostrarFeedback: instance.mostrarFeedback,
      mostrarMarcacoes: instance.mostrarMarcacoes,
    }).toEqual({
      ocultarNomes: expected,
      ocultarNome: expected,
      mostrarPendencias: expected,
      mostrarFeedback: expected,
      mostrarMarcacoes: expected,
    });
    expect(await validateQuery(query)).toEqual([]);
  });

  it('rejects invalid non-boolean value for flags', async () => {
    const errors = await validateQuery({
      formato: 'PDF',
      ocultarNomes: 'invalido',
      ocultarNome: 'invalido',
      mostrarPendencias: 'invalido',
      mostrarFeedback: 'invalido',
      mostrarMarcacoes: 'invalido',
    });
    const properties = errors.map((e) => e.property);
    expect(properties).toEqual(
      expect.arrayContaining([
        'ocultarNomes',
        'ocultarNome',
        'mostrarPendencias',
        'mostrarFeedback',
        'mostrarMarcacoes',
      ]),
    );
  });
});
