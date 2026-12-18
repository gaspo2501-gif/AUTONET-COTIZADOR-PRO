import { Vehicle } from '../types/stock';
import { ADVISOR_INFO } from '../constants/advisor';
import { photoToJpeg } from './proformaPdf';

/** Las fotos del peritaje vienen recortadas; para mandarlas se piden en tamaño grande. */
export function fullSizePhoto(url: string): string {
  return url.replace(/\?w=\d+&h=\d+/, '?w=1600&h=1600');
}

export function thumbPhoto(url: string): string {
  return url.replace(/\?w=\d+&h=\d+/, '?w=300&h=300');
}

/** Todas las fotos que tiene la unidad (web o peritaje), sin repetir. */
export function vehiclePhotos(v: Vehicle): string[] {
  const list = v.fotos && v.fotos.length ? v.fotos : v.fotoPrincipal ? [v.fotoPrincipal] : [];
  return Array.from(new Set(list.filter(Boolean)));
}

export function defaultPhotosMessage(v: Vehicle): string {
  const auto = [v.marca, v.modelo, v.anio].filter(Boolean).join(' ');
  const km = typeof v.kilometraje === 'number' && v.kilometraje > 0 ? ` con ${v.kilometraje.toLocaleString('es-AR')} km` : '';
  return `¡Hola! Te comparto las fotos del ${auto}${km}. Cualquier consulta quedo a disposición.\n${ADVISOR_INFO.nombre} – Autonet Neuquén`;
}

function slug(s: string) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w]+/g, '_')
    .replace(/^_|_$/g, '');
}

/** Convierte las fotos elegidas en archivos JPG listos para compartir. Las que el navegador no deja leer se informan aparte. */
export async function photosToFiles(v: Vehicle, urls: string[]): Promise<{ files: File[]; failed: number }> {
  const base = slug(`${v.marca}_${v.modelo}_${v.anio}`);
  const results = await Promise.all(urls.map((u) => photoToJpeg(fullSizePhoto(u))));
  const files: File[] = [];
  results.forEach((r, i) => {
    if (r) files.push(new File([r.bytes], `${base}_${i + 1}.jpg`, { type: 'image/jpeg' }));
  });
  return { files, failed: results.filter((r) => !r).length };
}

export type ShareResult = 'compartido' | 'cancelado' | 'descargado';

/**
 * En el celular (y en Windows) abre el menú "Compartir" del sistema: se elige WhatsApp y el contacto,
 * y van las fotos con el mensaje. Si el navegador no puede compartir archivos, descarga las fotos
 * y copia el mensaje para pegarlo en WhatsApp Web.
 */
export async function sharePhotos(files: File[], text: string): Promise<ShareResult> {
  try {
    await navigator.clipboard?.writeText(text);
  } catch {
    /* sin permiso de portapapeles: no es grave */
  }
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files })) {
    try {
      await nav.share({ files, text });
      return 'compartido';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelado';
      // si falla por otro motivo, sigue con la descarga
    }
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
    await new Promise((r) => setTimeout(r, 250));
  }
  return 'descargado';
}
