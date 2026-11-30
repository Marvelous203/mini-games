import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_CONTENT_BUNDLE,
  type ContentBundle,
} from '@cbg/schema';
import { validateContentBundle } from '@cbg/game-engine';

interface StoredContentState {
  draft: ContentBundle;
  published: ContentBundle;
  history: ContentBundle[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CONTENT_FILE = path.join(DATA_DIR, 'content.json');

export class ContentStore {
  private state: StoredContentState;

  constructor() {
    this.state = this.load();
  }

  private load(): StoredContentState {
    try {
      if (fs.existsSync(CONTENT_FILE)) {
        const raw = fs.readFileSync(CONTENT_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as StoredContentState;
        if (parsed.published && parsed.draft) {
          return parsed;
        }
      }
    } catch {
      // Fall back to default seed
    }
    const initial: StoredContentState = {
      draft: structuredClone(DEFAULT_CONTENT_BUNDLE),
      published: structuredClone(DEFAULT_CONTENT_BUNDLE),
      history: [structuredClone(DEFAULT_CONTENT_BUNDLE)],
    };
    this.persist(initial);
    return initial;
  }

  private persist(state: StoredContentState): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(CONTENT_FILE, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to persist content.json:', err);
    }
  }

  getPublished(): ContentBundle {
    return this.state.published;
  }

  getDraft(): ContentBundle {
    return this.state.draft;
  }

  getHistory(): ContentBundle[] {
    return this.state.history;
  }

  updateDraft(nextDraft: ContentBundle): { ok: boolean; errors?: string[]; draft?: ContentBundle } {
    const validation = validateContentBundle(nextDraft);
    if (!validation.valid) {
      return { ok: false, errors: validation.errors };
    }
    this.state.draft = {
      ...nextDraft,
      status: 'draft',
    };
    this.persist(this.state);
    return { ok: true, draft: this.state.draft };
  }

  publishDraft(): { ok: boolean; errors?: string[]; published?: ContentBundle } {
    const validation = validateContentBundle(this.state.draft);
    if (!validation.valid) {
      return { ok: false, errors: validation.errors };
    }
    const nextVersion = this.state.published.version + 1;
    const published: ContentBundle = {
      ...structuredClone(this.state.draft),
      version: nextVersion,
      status: 'published',
      publishedAt: new Date().toISOString(),
    };
    this.state.published = published;
    this.state.draft = { ...structuredClone(published), status: 'draft' };
    this.state.history = [published, ...this.state.history].slice(0, 20);
    this.persist(this.state);
    return { ok: true, published };
  }

  rollbackToVersion(version: number): { ok: boolean; published?: ContentBundle } {
    const target = this.state.history.find((h) => h.version === version);
    if (!target) return { ok: false };
    const nextVersion = this.state.published.version + 1;
    const published: ContentBundle = {
      ...structuredClone(target),
      version: nextVersion,
      status: 'published',
      publishedAt: new Date().toISOString(),
    };
    this.state.published = published;
    this.state.draft = { ...structuredClone(published), status: 'draft' };
    this.state.history = [published, ...this.state.history].slice(0, 20);
    this.persist(this.state);
    return { ok: true, published };
  }
}
