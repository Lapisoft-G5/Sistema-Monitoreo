import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';
import { ForbiddenException } from '@nestjs/common';
import { RoleCode } from '../../../common/enums/role.enum.js';
import { PlantillaService } from './plantilla.service.js';
import { PrerrequisitosDirectorService } from './prerrequisitos-director.service.js';
import { ValePlantillaService } from '../../solicitudes-plantilla/services/vale-plantilla.service.js';
import { PlantillaRepository } from '../repositories/plantilla.repository.js';

/**
 * El subdirector no tiene plantillas propias: monitorea con la del director de
 * su institución. Antes podía clonarla (sin cupo, porque no figura en el mapa de
 * cargos del vale), y su clon quedaba sellado `director_ie`, de modo que al
 * pasarlo a Vigente archivaba la vigente del director.
 */
describe('PlantillaService - el subdirector no gestiona plantillas', () => {
  const sub = { id: 'user-sub', role: RoleCode.SUBDIRECTOR, institucionId: 'ie-1' };

  const delDirector = {
    id: 'p-dir',
    tipoMonitoreo: 'DOCENTE' as const,
    anioAcademico: new Date().getFullYear(),
    version: 1,
    baremo: 'Vigente' as const,
    descripcion: 'Del director',
    estado: 'Vigente' as const,
    autorId: 'user-dir',
    rolAutorAlCrear: 'director_ie' as const,
    institucionId: 'ie-1',
    autorizada: true,
    niveles: [],
    desempenos: [],
    ejesItems: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lema: null,
  };

  let service: PlantillaService;
  let repo: Record<string, jest.Mock<any>>;
  let vales: { consumirParaCrear: jest.Mock<any> };

  beforeEach(async () => {
    repo = {
      findById: jest.fn<any>().mockResolvedValue(delDirector),
      findAll: jest.fn<any>().mockResolvedValue([]),
      countFichasAsociadas: jest.fn<any>().mockResolvedValue(0),
      create: jest.fn<any>(),
      updateInPlace: jest.fn<any>(),
      versionarConClon: jest.fn<any>(),
      updateEstado: jest.fn<any>(),
      activarArchivando: jest.fn<any>(),
      clone: jest.fn<any>(),
      findFichasByPlantilla: jest.fn<any>().mockResolvedValue([]),
      eliminarConCascade: jest.fn<any>(),
    };
    vales = { consumirParaCrear: jest.fn<any>().mockResolvedValue(null) };
    const moduleRef = await Test.createTestingModule({
      providers: [
        PlantillaService,
        { provide: PlantillaRepository, useValue: repo },
        {
          provide: PrerrequisitosDirectorService,
          useValue: { asegurar: jest.fn<any>().mockResolvedValue(undefined) },
        },
        {
          provide: ValePlantillaService,
          useValue: { ...vales, marcarConsumido: jest.fn<any>() },
        },
      ],
    }).compile();
    service = moduleRef.get(PlantillaService);
  });

  it('no puede duplicar (clonar) la plantilla del director', async () => {
    await expect(service.duplicar('p-dir', sub)).rejects.toThrow(ForbiddenException);
    await expect(service.duplicar('p-dir', sub)).rejects.toThrow(/Subdirector/);
    expect(repo.clone).not.toHaveBeenCalled();
  });

  it('no puede crear una plantilla', async () => {
    const dto: any = { tipoMonitoreo: 'DOCENTE', anioAcademico: new Date().getFullYear() };
    await expect(service.create(dto, sub)).rejects.toThrow(ForbiddenException);
    expect(repo.create).not.toHaveBeenCalled();
  });

  it('no puede cambiar el estado de la plantilla del director', async () => {
    await expect(service.cambiarEstado('p-dir', { estado: 'Historico' }, sub)).rejects.toThrow(
      ForbiddenException,
    );
    expect(repo.updateEstado).not.toHaveBeenCalled();
    expect(repo.activarArchivando).not.toHaveBeenCalled();
  });

  it('no puede editar la plantilla del director', async () => {
    await expect(service.update('p-dir', { data: {} } as any, sub)).rejects.toThrow(
      ForbiddenException,
    );
    expect(repo.updateInPlace).not.toHaveBeenCalled();
    expect(repo.versionarConClon).not.toHaveBeenCalled();
  });

  it('no puede eliminar la plantilla del director', async () => {
    await expect(service.eliminar('p-dir', sub)).rejects.toThrow(ForbiddenException);
    expect(repo.eliminarConCascade).not.toHaveBeenCalled();
  });

  it('sí puede leer la del director de su institución', async () => {
    await expect(service.findById('p-dir', sub)).resolves.toMatchObject({ id: 'p-dir' });
  });
});
