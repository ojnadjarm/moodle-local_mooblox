import type { GuideDto, MediaDto, ModuleDto, SectionDto, WorldDto } from './dto';
import type { Activity, Guide, Media, Section, WorldData } from './types';

/** Maps the get_world reply to domain objects. */
export function toWorld(dto: WorldDto): WorldData {
  return {
    courseId: dto.courseid,
    courseName: dto.coursename,
    firstName: dto.firstname,
    sections: dto.sections.map(toSection),
    nextChange: dto.nextchange ?? 0,
    guide: toGuide(dto.guide),
  };
}

function toGuide(dto: GuideDto | null | undefined): Guide | null {
  if (dto?.source === 'flow') return { source: 'flow', next: dto.next ?? null, sections: dto.sections ?? [] };
  return dto?.source === 'sequence' ? { source: 'sequence' } : null;
}

function toSection(dto: SectionDto): Section {
  return {
    id: dto.id,
    number: dto.number,
    name: dto.name,
    available: dto.available,
    availableInfo: dto.availableinfo,
    lock: dto.lock ?? '',
    activities: dto.modules.map((m) => toActivity(m, dto.id)),
    ...(dto.slots !== undefined ? { slots: Math.max(dto.modules.length, dto.slots) } : {}),
  };
}

function toActivity(dto: ModuleDto, sectionId: number): Activity {
  return {
    id: dto.id,
    sectionId,
    modname: dto.modname,
    name: dto.name,
    url: dto.url,
    purpose: dto.purpose,
    iconUrl: dto.icon,
    available: dto.available,
    availableInfo: dto.availableinfo,
    lock: dto.lock ?? '',
    completion: { tracking: dto.completion, state: dto.state, automatic: dto.isautomatic, done: dto.done ?? false },
    dates: dto.dates.map((d) => ({ label: d.label, timestamp: d.timestamp })),
    media: toMedia(dto.media),
  };
}

function toMedia(dto: MediaDto | undefined): Media | null {
  if (dto?.type !== 'file' && dto?.type !== 'link') {
    return null;
  }
  return { type: dto.type, mimetype: dto.mimetype, src: dto.src };
}

