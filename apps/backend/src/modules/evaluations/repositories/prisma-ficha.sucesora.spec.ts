import { jest } from '@jest/globals';
import { PrismaFichaRepository } from './prisma-ficha.repository.js';
import type { PrismaService } from '../../../shared/prisma/prisma.service.js';

/**
 * La sucesora de una plantilla versionada. La de la I.E. es del cargo: si el
 * director B versiona la del director A, la ficha en borrador debe encontrarla.
 * Las personales (coordinador, jefe de taller) siguen siendo de su autor.
 */

const montar = () => {
  const prisma = {
    plantillaMonitoreo: {
      findFirst: jest.fn<(args: unknown) => Promise<unknown>>().mockResolvedValue({ id: 'v2' }),
    },
  };
  const repo = new PrismaFichaRepository(prisma as unknown as PrismaService);
  const where = () =>
    (prisma.plantillaMonitoreo.findFirst.mock.calls[0][0] as { where: Record<string, unknown> })
      .where;
  return { repo, where };
};

describe('PrismaFichaRepository.findPlantillaVigente: sucesora', () => {
  it('la del director se busca por institución y rol, sin autor', async () => {
    const { repo, where } = montar();

    await repo.findPlantillaVigente('DOCENTE', 2026, {
      institucionId: 'ie-1',
      autorId: 'u-dir-A',
      rolAutorAlCrear: 'director_ie',
    });

    expect(where()).toMatchObject({ institucionId: 'ie-1', rolAutorAlCrear: 'director_ie' });
    expect(where()).not.toHaveProperty('autorId');
  });

  it.each(['coordinador_pedagogico', 'jefe_taller'])(
    'la de %s sigue siendo de su autor',
    async (rol) => {
      const { repo, where } = montar();

      await repo.findPlantillaVigente('DOCENTE', 2026, {
        institucionId: 'ie-1',
        autorId: 'u-persona',
        rolAutorAlCrear: rol,
      });

      expect(where()).toMatchObject({ institucionId: 'ie-1', autorId: 'u-persona' });
    },
  );

  it('sin dueño usa el catálogo de la UGEL', async () => {
    const { repo, where } = montar();

    await repo.findPlantillaVigente('DOCENTE', 2026);

    expect(where()).toMatchObject({ institucionId: null });
    expect(where()).not.toHaveProperty('autorId');
  });
});
