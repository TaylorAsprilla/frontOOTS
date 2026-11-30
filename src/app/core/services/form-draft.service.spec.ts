import { TestBed } from '@angular/core/testing';
import { DRAFT_TTL_MS, FormDraftService } from './form-draft.service';
import { TokenStorageService } from './token-storage.service';

describe('FormDraftService', () => {
  let service: FormDraftService;
  let userId: number | undefined;

  beforeEach(() => {
    userId = 7;
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [{ provide: TokenStorageService, useValue: { getUser: () => (userId ? { id: userId } : null) } }],
    });
    service = TestBed.inject(FormDraftService);
  });

  afterEach(() => localStorage.clear());

  it('saves and recovers a draft for the same user', () => {
    service.save('form', { firstName: 'Ana' });
    expect(service.load<{ firstName: string }>('form')?.value).toEqual({ firstName: 'Ana' });
  });

  it('never shows one user the draft of another', () => {
    service.save('form', { firstName: 'Ana' });
    userId = 8;
    expect(service.load('form')).toBeNull();
    userId = 7;
    expect(service.load('form')).not.toBeNull();
  });

  it('does nothing without an authenticated user', () => {
    userId = undefined;
    service.save('form', { firstName: 'Ana' });
    expect(localStorage.length).toBe(0);
    expect(service.load('form')).toBeNull();
  });

  it('discards drafts older than 24 hours', () => {
    const old = new Date(Date.now() - DRAFT_TTL_MS - 1000).toISOString();
    localStorage.setItem('oots.draft.7.form', JSON.stringify({ savedAt: old, value: { a: 1 } }));
    expect(service.load('form')).toBeNull();
    expect(localStorage.getItem('oots.draft.7.form')).toBeNull();
  });

  it('ignores corrupted data', () => {
    localStorage.setItem('oots.draft.7.form', '{not json');
    expect(service.load('form')).toBeNull();
  });

  it('clears one draft, or every draft on sign out, without touching other data', () => {
    localStorage.setItem('currentUser', 'session');
    service.save('a', { x: 1 });
    service.save('b', { x: 2 });
    service.clear('a');
    expect(service.load('a')).toBeNull();
    expect(service.load('b')).not.toBeNull();
    service.clearAll();
    expect(service.load('b')).toBeNull();
    expect(localStorage.getItem('currentUser')).toBe('session');
  });
});
