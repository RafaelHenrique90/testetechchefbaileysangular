import { TestBed } from '@angular/core/testing';
import { EMPTY, Observable, Subject, of } from 'rxjs';
import { App } from './app';
import { WhatsAppEvent } from './dto/whatsapp.dto';
import { WhatsAppService } from './services/whatsapp.service';

describe('App', () => {
  const api = {
    getStatus: vi.fn(),
    getConversations: vi.fn(),
    syncContacts: vi.fn(),
    getMessages: vi.fn(),
    importContacts: vi.fn(),
    sendMessage: vi.fn(),
    sendAudio: vi.fn(),
    sendVisual: vi.fn(),
    getStickers: vi.fn(),
    getStickerSyncStatus: vi.fn(),
    syncStickers: vi.fn(),
    sendSavedSticker: vi.fn(),
    stickerUrl: vi.fn((sticker: { id: string }) => `http://127.0.0.1:3000/stickers/${sticker.id}/image`),
    audioUrl: vi.fn((message: { id: string }) => `http://127.0.0.1:3000/audio/${message.id}`),
    visualUrl: vi.fn((message: { id: string }) => `http://127.0.0.1:3000/visual/${message.id}`),
    events: vi.fn((): Observable<WhatsAppEvent> => EMPTY),
  };

  beforeEach(async () => {
    api.getStatus.mockReturnValue(of({ status: 'awaiting_qr', qrDataUrl: 'data:image/png;base64,cXI=' }));
    api.getConversations.mockReturnValue(of([]));
    api.syncContacts.mockReturnValue(of({ before: 0, after: 0 }));
    api.getMessages.mockReturnValue(of([]));
    api.getStickers.mockReturnValue(of([]));
    api.getStickerSyncStatus.mockReturnValue(of({ observed: 0, saved: 0, lastResult: 'waiting', lastAt: null }));
    api.syncStickers.mockReturnValue(of({ stickers: [], status: { observed: 0, saved: 0, lastResult: 'waiting', lastAt: null } }));
    api.events.mockReturnValue(EMPTY);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [{ provide: WhatsAppService, useValue: api }],
    }).compileComponents();
  });

  it('mostra o QR Code retornado pela API', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    expect(image.src).toBe('data:image/png;base64,cXI=');
    expect(fixture.nativeElement.textContent).toContain('Aguardando leitura do QR Code');
  });

  it('importa nomes da agenda e atualiza a lista de contatos', async () => {
    const jid = '5511999999999@s.whatsapp.net';
    api.getStatus.mockReturnValue(of({ status: 'connected', qrDataUrl: null }));
    api.getConversations.mockReturnValueOnce(of([
      { id: jid, name: '5511999999999', phone: '5511999999999', lastMessage: null, updatedAt: null }
    ])).mockReturnValue(of([
      { id: jid, name: 'Ana da agenda', phone: '5511999999999', lastMessage: null, updatedAt: null }
    ]));
    api.importContacts.mockReturnValue(of({ found: 1, matched: 1, imported: 1 }));
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    const file = new File(['BEGIN:VCARD\nFN:Ana da agenda\nTEL:+5511999999999\nEND:VCARD'],
      'contatos.vcf', { type: 'text/vcard' });
    const input = fixture.nativeElement.querySelector('#contacts-input') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(api.importContacts).toHaveBeenCalledWith(file);
    expect(fixture.nativeElement.querySelector('.contact-name').textContent).toContain('Ana da agenda');
    expect(fixture.nativeElement.textContent).toContain('1 contato(s) adicionado(s) ou atualizado(s)');
  });

  it('mostra contato sem conversa e inicia mensagem após sincronizar', async () => {
    const jid = '5511888888888@s.whatsapp.net';
    api.getStatus.mockReturnValue(of({ status: 'connected', qrDataUrl: null }));
    api.getConversations.mockReturnValue(of([]));
    api.syncContacts.mockReturnValue(of({ before: 0, after: 1 }));
    api.getConversations.mockReturnValueOnce(of([])).mockReturnValue(of([
      { id: jid, name: 'Contato sem conversa', phone: '5511888888888', lastMessage: null, updatedAt: null },
    ]));
    api.getMessages.mockReturnValue(of([]));
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.contact-sync button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.syncContacts).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Contato sem conversa');
    (fixture.nativeElement.querySelector('.contact-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nenhuma mensagem sincronizada nesta conversa.');
    expect(fixture.nativeElement.querySelector('#message')).toBeTruthy();
  });

  it('abre o contato e envia e recebe mensagens na conversa selecionada', async () => {
    const jid = '5511999999999@s.whatsapp.net';
    const incoming = new Subject<WhatsAppEvent>();
    api.getStatus.mockReturnValue(of({ status: 'connected', qrDataUrl: null }));
    api.getConversations.mockReturnValue(of([{ id: jid, name: 'Ana', phone: '5511999999999', lastMessage: 'Oi', updatedAt: null }]));
    api.getMessages.mockReturnValue(of([{ id: 'm1', jid, fromMe: false, text: 'Oi', kind: 'text', timestamp: '2026-12-23T12:00:00.000Z' }]));
    api.sendMessage.mockReturnValue(of({ id: 'm2', to: jid, message: { id: 'm2', jid, fromMe: true, text: 'Olá Ana', kind: 'text', timestamp: '2026-12-23T12:01:00.000Z' } }));
    api.events.mockReturnValue(incoming.asObservable());

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.contact-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Oi');

    const input = fixture.nativeElement.querySelector('#message') as HTMLTextAreaElement;
    input.value = 'Olá Ana';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    const sendButton = fixture.nativeElement.querySelector('.composer button') as HTMLButtonElement;
    expect(sendButton.disabled).toBe(false);
    sendButton.click();
    fixture.detectChanges();
    expect(api.sendMessage).toHaveBeenCalledWith({ to: jid, text: 'Olá Ana' });
    expect(fixture.nativeElement.textContent).toContain('Olá Ana');

    incoming.next({ type: 'message', data: { id: 'm3', jid, fromMe: false, text: 'Tudo bem?', kind: 'text', timestamp: '2026-12-23T12:02:00.000Z', audioAvailable: false, audioMimeType: null, visualAvailable: false, visualMimeType: null } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Tudo bem?');
  });

  it('grava, envia e reproduz um áudio na conversa', async () => {
    const jid = '5511999999999@s.whatsapp.net';
    const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    const createUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const revokeUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const stopTrack = vi.fn();
    class FakeMediaRecorder {
      static isTypeSupported(type: string): boolean { return type === 'audio/webm;codecs=opus'; }
      readonly mimeType = 'audio/webm;codecs=opus';
      state: RecordingState = 'inactive';
      ondataavailable: ((event: BlobEvent) => void) | null = null;
      onstop: (() => void) | null = null;
      start(): void { this.state = 'recording'; }
      stop(): void {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['audio']) } as BlobEvent);
        this.onstop?.();
      }
      addEventListener(): void {}
    }

    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: {
      getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: stopTrack }] }))
    } });
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:gravacao') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);

    try {
      api.getStatus.mockReturnValue(of({ status: 'connected', qrDataUrl: null }));
      api.getConversations.mockReturnValue(of([{ id: jid, name: 'Ana', phone: '5511999999999', lastMessage: null, updatedAt: null }]));
      api.getMessages.mockReturnValue(of([]));
      api.sendAudio.mockReturnValue(of({ id: 'a1', to: jid, message: {
        id: 'a1', jid, fromMe: true, text: '', kind: 'audio',
        timestamp: '2026-12-23T12:00:00.000Z', audioAvailable: true, audioMimeType: 'audio/ogg'
      } }));

      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('.contact-button') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('.audio-actions button') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Gravando...');
      (fixture.nativeElement.querySelector('.audio-actions button') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Enviar áudio');
      (fixture.nativeElement.querySelector('.audio-actions button') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(api.sendAudio).toHaveBeenCalledWith(jid, expect.any(Blob));
      expect(stopTrack).toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('.message-bubble audio').src).toContain('/audio/a1');
    } finally {
      vi.unstubAllGlobals();
      if (mediaDevicesDescriptor) Object.defineProperty(navigator, 'mediaDevices', mediaDevicesDescriptor);
      else Reflect.deleteProperty(navigator, 'mediaDevices');
      if (createUrlDescriptor) Object.defineProperty(URL, 'createObjectURL', createUrlDescriptor);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (revokeUrlDescriptor) Object.defineProperty(URL, 'revokeObjectURL', revokeUrlDescriptor);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('mostra imagens e figurinhas na conversa e envia a imagem selecionada nos dois formatos', async () => {
    const jid = '5511999999999@s.whatsapp.net';
    const createUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const revokeUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:imagem') });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    try {
      api.getStatus.mockReturnValue(of({ status: 'connected', qrDataUrl: null }));
      api.getConversations.mockReturnValue(of([{ id: jid, name: 'Ana', phone: '5511999999999', lastMessage: null, updatedAt: null }]));
      api.getMessages.mockReturnValue(of([
        { id: 'i1', jid, fromMe: false, kind: 'image', text: '', timestamp: '2026-12-23T12:00:00.000Z', visualAvailable: true },
        { id: 's1', jid, fromMe: false, kind: 'sticker', text: '', timestamp: '2026-12-23T12:01:00.000Z', visualAvailable: true },
      ]));
      api.sendVisual.mockImplementation((to, _file, kind) => of({
        id: 'sent', to, message: { id: 'sent', jid: to, fromMe: true, kind, text: '', timestamp: '2026-12-23T12:02:00.000Z', visualAvailable: true }
      }));
      const fixture = TestBed.createComponent(App);
      await fixture.whenStable();
      fixture.detectChanges();
      (fixture.nativeElement.querySelector('.contact-button') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
      const visuals = fixture.nativeElement.querySelectorAll('.message-image') as NodeListOf<HTMLImageElement>;
      expect(visuals.length).toBe(2);
      expect(visuals[0].src).toContain('/visual/i1');
      expect(visuals[1].classList.contains('sticker')).toBe(true);
      const input = fixture.nativeElement.querySelector('#image-input') as HTMLInputElement;
      const image = new File(['png'], 'foto.png', { type: 'image/png' });
      const choose = () => {
        Object.defineProperty(input, 'files', { configurable: true, value: [image] });
        input.dispatchEvent(new Event('change'));
        fixture.detectChanges();
      };
      choose();
      expect((fixture.nativeElement.querySelector('.image-preview') as HTMLImageElement).src).toContain('blob:imagem');
      (fixture.nativeElement.querySelectorAll('.image-actions button')[0] as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(api.sendVisual).toHaveBeenCalledWith(jid, image, 'image');
      choose();
      (fixture.nativeElement.querySelectorAll('.image-actions button')[1] as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(api.sendVisual).toHaveBeenCalledWith(jid, image, 'sticker');
      expect(URL.revokeObjectURL).toHaveBeenCalled();
    } finally {
      if (createUrlDescriptor) Object.defineProperty(URL, 'createObjectURL', createUrlDescriptor);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (revokeUrlDescriptor) Object.defineProperty(URL, 'revokeObjectURL', revokeUrlDescriptor);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('mostra galeria de figurinhas sincronizadas e envia a escolhida', async () => {
    const jid = '5511999999999@s.whatsapp.net';
    const sticker = { id: 'a'.repeat(64), timestamp: '2026-12-23T12:00:00.000Z', favorite: true };
    api.getStatus.mockReturnValue(of({ status: 'connected', qrDataUrl: null }));
    api.getConversations.mockReturnValue(of([{ id: jid, name: 'Ana', phone: '5511999999999', lastMessage: null, updatedAt: null }]));
    api.getStickers.mockReturnValue(of([sticker]));
    api.getStickerSyncStatus.mockReturnValue(of({ observed: 1, saved: 1, lastResult: 'saved', lastAt: '2026-12-23T12:00:00.000Z' }));
    api.syncStickers.mockReturnValue(of({ stickers: [sticker], status: { observed: 1, saved: 1, lastResult: 'saved', lastAt: '2026-12-23T12:00:00.000Z' } }));
    api.sendSavedSticker.mockReturnValue(of({ id: 'sent', to: jid, message: {
      id: 'sent', jid, fromMe: true, kind: 'sticker', text: '', timestamp: '2026-12-23T12:01:00.000Z', visualAvailable: true
    } }));
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.contact-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('.sticker-library > button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.getStickers).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('1 favorita(s) na galeria.');
    (fixture.nativeElement.querySelectorAll('.sticker-library > button')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.syncStickers).toHaveBeenCalled();
    expect((fixture.nativeElement.querySelector('.sticker-grid img') as HTMLImageElement).src).toContain(sticker.id);
    expect(fixture.nativeElement.querySelector('.sticker-grid button.favorite')).toBeTruthy();
    (fixture.nativeElement.querySelector('.sticker-grid button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.sendSavedSticker).toHaveBeenCalledWith(jid, sticker);
    expect(fixture.nativeElement.querySelector('.message-image.sticker')).toBeTruthy();
  });
});
