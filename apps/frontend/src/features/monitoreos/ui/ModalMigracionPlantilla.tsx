import { useState } from 'react';
import { AlertCircle, ArrowRight, X } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Badge } from '@/shared/ui/badge';

interface ModalMigracionPlantillaProps {
  isOpen: boolean;
  onClose: () => void;
  fichaId: string;
  plantillaActualId: string;
  plantillaNuevaId: string;
  plantillaNuevaNombre: string;
  onMigrar: () => Promise<void>;
}

export const ModalMigracionPlantilla = ({
  isOpen,
  onClose,
  plantillaNuevaNombre,
  onMigrar,
}: ModalMigracionPlantillaProps) => {
  const [loading, setLoading] = useState<'migrar' | null>(null);

  if (!isOpen) return null;

  const handleMigrar = async () => {
    setLoading('migrar');
    try {
      await onMigrar();
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <Card className="bg-surface w-full max-w-[600px] border border-border rounded-2xl shadow-xl overflow-hidden animate-in zoom-in-95 duration-200">
        <div className="p-5 border-b border-border bg-amber-50/30">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-6 w-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <Badge className="bg-amber-100 text-amber-700 border-amber-200 font-bold text-[10px]">
                ILA-0046: Plantilla actualizada
              </Badge>
              <h3 className="text-base font-extrabold text-slate-800">
                La plantilla original pasó a Histórico
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                La plantilla que estás usando fue archivada porque se publicó una nueva
                versión. Tu borrador sigue vinculado a la versión anterior, que ya no
                admite cambios: migra tus respuestas para poder continuar.
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 space-y-3">
          <div className="text-xs font-extrabold text-slate-400 uppercase tracking-widest">
            Para continuar
          </div>

          <button
            onClick={handleMigrar}
            disabled={!!loading}
            className="w-full text-left p-4 border-2 border-primary/30 bg-primary-light/30 rounded-xl hover:border-primary hover:bg-primary-light/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed group"
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
                {loading === 'migrar' ? (
                  <span className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <ArrowRight className="h-4 w-4" />
                )}
              </div>
              <div className="space-y-1 flex-1">
                <div className="text-sm font-extrabold text-slate-800 group-hover:text-primary">
                  Migrar respuestas a la nueva versión
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Tus niveles y checklist se conservan mapeando desempeños por nombre
                  y aspectos por descripción. Si una respuesta no tiene equivalente en la
                  nueva plantilla, se pierde.
                </p>
                <div className="text-[10px] font-bold text-primary mt-1">
                  → {plantillaNuevaNombre}
                </div>
              </div>
            </div>
          </button>
        </div>

        <div className="p-4 border-t border-border bg-slate-50 flex justify-end">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={!!loading}
            className="text-xs font-bold text-slate-600 border-slate-200 px-4 py-2 h-9 rounded-lg"
          >
            <X className="h-4 w-4 mr-1.5" />
            Cancelar
          </Button>
        </div>
      </Card>
    </div>
  );
};
