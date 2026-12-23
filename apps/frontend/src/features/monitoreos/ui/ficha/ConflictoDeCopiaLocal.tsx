import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/ui/alert-dialog';

interface Props {
  abierto: boolean;
  onRecuperar: () => void;
  onDescartar: () => void;
}

/**
 * Elección entre la copia local sin guardar y la versión del servidor.
 *
 * No usa `ConfirmModal` ni `onOpenChange`: ahí Escape equivale a una de las
 * respuestas, y aquí descartar tiene que ser siempre un click explícito.
 */
export const ConflictoDeCopiaLocal = ({ abierto, onRecuperar, onDescartar }: Props) => (
  <AlertDialog open={abierto}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Tiene cambios sin guardar en este equipo</AlertDialogTitle>
        <AlertDialogDescription>
          La versión del servidor es distinta de la que usted estaba editando. Puede recuperar
          sus cambios o usar la versión del servidor; en este último caso, los cambios de este
          equipo se descartan.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel onClick={onDescartar}>Usar la versión del servidor</AlertDialogCancel>
        <AlertDialogAction onClick={onRecuperar}>Recuperar mis cambios</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
