import type { ProblemDelivery } from '@/types/problem';
import type { RoomStudent } from '@/types/room';

export const MAX_DELIVERY_URL_LENGTH = 2048;

export type DeliveredStudent = { student: RoomStudent; delivery: ProblemDelivery };

export type StudentsByDelivery = {
  delivered: DeliveredStudent[];
  pending: RoomStudent[];
};

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

// The API validates the link again (no IP hosts or credentials); this only catches typos early.
export function validateDeliveryUrl(value: string): string | undefined {
  const url = value.trim();
  if (!url) return 'Informe o link da entrega.';
  if (url.length > MAX_DELIVERY_URL_LENGTH) {
    return `O link deve ter no máximo ${MAX_DELIVERY_URL_LENGTH} caracteres.`;
  }
  if (/\s/.test(url) || !isHttpsUrl(url)) {
    return 'Use um link HTTPS válido, como uma pasta do Google Drive ou um repositório do GitHub.';
  }
  return undefined;
}

export function groupStudentsByDelivery(
  students: RoomStudent[],
  deliveries: ProblemDelivery[],
): StudentsByDelivery {
  const byAuthor = new Map(deliveries.map((delivery) => [delivery.enviadoPor.id, delivery]));
  const result: StudentsByDelivery = { delivered: [], pending: [] };
  for (const student of students) {
    const delivery = byAuthor.get(student.id);
    if (delivery) result.delivered.push({ student, delivery });
    else result.pending.push(student);
  }
  return result;
}
