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
  const whereUsado = () => {
    const llamada = prisma.plantillaMonitoreo.findFirst.mock.calls[0][0] as {
      where: Record<string, unknown>;
    };
    return llamada.where;
  };
  return { repo, whereUsado };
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
});
