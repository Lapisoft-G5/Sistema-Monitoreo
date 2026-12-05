import { jest } from '@jest/globals';
import { PrismaCronogramaRepository } from './prisma-cronograma.repository.js';
import type { PrismaService } from '../../../shared/prisma/prisma.service.js';

/**
 * La plantilla con la que monitorea cada actor se busca por su institución y,
 * en el coordinador y el jefe de taller, por la persona. Sin eso, con varias
 * II.EE. que tienen plantilla propia, la visita de una tomaba la de otra.
 */

const montar = (rol: string, usuarioId = 'u-monitor', encontrada: unknown = { id: 'p-1' }) => {
  const prisma = {
    especialista: {
      findUnique: jest.fn<() => Promise<unknown>>().mockResolvedValue({
        persona: { usuario: { id: usuarioId, rol: { codigo: rol } } },
      }),
    },
    plantillaMonitoreo: {
      findFirst: jest.fn<(args: unknown) => Promise<unknown>>().mockResolvedValue(encontrada),
    },
  };
  const repo = new PrismaCronogramaRepository(prisma as unknown as PrismaService);
  const whereUsado = (n = 0) => {
    const llamada = prisma.plantillaMonitoreo.findFirst.mock.calls[n][0] as {
      where: Record<string, unknown>;
    };
    return llamada.where;
  };
  return { repo, whereUsado, prisma };
};

describe('PrismaCronogramaRepository.findPlantillaVigentePara', () => {
  it('el director usa la plantilla director_ie de la institución de la visita', async () => {
    const { repo, whereUsado } = montar('director_institucion');

    expect(await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A')).toBe('p-1');

    expect(whereUsado()).toMatchObject({ rolAutorAlCrear: 'director_ie', institucionId: 'ie-A' });
    expect(whereUsado()).not.toHaveProperty('autorId');
  });

  it('dos instituciones distintas consultan cada una la suya', async () => {
    const a = montar('director_institucion');
    const b = montar('director_institucion');

    await a.repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A');
    await b.repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-2', 'ie-B');

    expect(a.whereUsado().institucionId).toBe('ie-A');
    expect(b.whereUsado().institucionId).toBe('ie-B');
  });

  it('el subdirector usa la del director, pero de su misma institución', async () => {
    const { repo, whereUsado } = montar('subdirector');

    await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A');

    expect(whereUsado()).toMatchObject({ rolAutorAlCrear: 'director_ie', institucionId: 'ie-A' });
  });

  it.each([['coordinador_pedagogico'], ['jefe_taller']])(
    '%s usa la plantilla propia de esa persona en su institución',
    async (rol) => {
      const { repo, whereUsado } = montar(rol, 'u-persona');

      await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A');

      expect(whereUsado()).toMatchObject({
        rolAutorAlCrear: rol,
        institucionId: 'ie-A',
        autorId: 'u-persona',
      });
    },
  );

  it('el especialista usa la oficial de la UGEL, sin filtrar por institución', async () => {
    const { repo, whereUsado } = montar('especialista');

    await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A');

    expect(whereUsado()).toMatchObject({ rolAutorAlCrear: 'jefe_gestion' });
    expect(whereUsado()).not.toHaveProperty('institucionId');
    expect(whereUsado()).not.toHaveProperty('autorId');
  });

  it('devuelve null si no hay plantilla', async () => {
    const { repo } = montar('director_institucion', 'u', null);

    expect(await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A')).toBeNull();
  });

  describe('sin plantilla propia cae a la oficial de la UGEL', () => {
    const montarConFallback = (rol: string, propia: unknown, ugel: unknown) => {
      const m = montar(rol, 'u-persona', null);
      m.prisma.plantillaMonitoreo.findFirst
        .mockResolvedValueOnce(propia)
        .mockResolvedValueOnce(ugel);
      return m;
    };

    it('una I.E. sin plantilla propia usa la de la UGEL', async () => {
      const { repo, whereUsado } = montarConFallback('director_institucion', null, {
        id: 'p-ugel',
      });

      expect(await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A')).toBe('p-ugel');

      expect(whereUsado(0)).toMatchObject({
        rolAutorAlCrear: 'director_ie',
        institucionId: 'ie-A',
      });
      expect(whereUsado(1)).toMatchObject({
        rolAutorAlCrear: 'jefe_gestion',
        institucionId: null,
        anioAcademico: 2026,
        tipoMonitoreo: 'DOCENTE',
      });
    });

    it('una I.E. con plantilla propia usa la suya y no consulta la UGEL', async () => {
      const { repo, prisma } = montarConFallback(
        'director_institucion',
        { id: 'p-propia' },
        {
          id: 'p-ugel',
        },
      );

      expect(await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A')).toBe('p-propia');
      expect(prisma.plantillaMonitoreo.findFirst).toHaveBeenCalledTimes(1);
    });

    it('la propia de otra I.E. no se cruza: se consulta siempre con la institución de la visita', async () => {
      const { repo, whereUsado } = montarConFallback('director_institucion', null, {
        id: 'p-ugel',
      });

      await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-B');

      expect(whereUsado(0).institucionId).toBe('ie-B');
    });

    it('el coordinador con plantilla propia usa la suya', async () => {
      const { repo, whereUsado, prisma } = montarConFallback(
        'coordinador_pedagogico',
        { id: 'p-coord' },
        { id: 'p-ugel' },
      );

      expect(await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A')).toBe('p-coord');
      expect(whereUsado(0)).toMatchObject({ autorId: 'u-persona' });
      expect(prisma.plantillaMonitoreo.findFirst).toHaveBeenCalledTimes(1);
    });

    it('el coordinador sin propia usa la de la UGEL', async () => {
      const { repo } = montarConFallback('coordinador_pedagogico', null, { id: 'p-ugel' });

      expect(await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A')).toBe('p-ugel');
    });

    it('devuelve null si no hay ni propia ni de la UGEL', async () => {
      const { repo } = montarConFallback('director_institucion', null, null);

      expect(await repo.findPlantillaVigentePara('DOCENTE', 2026, 'm-1', 'ie-A')).toBeNull();
    });
  });
});
