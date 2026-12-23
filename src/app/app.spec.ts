import { TestBed } from '@angular/core/testing';
import { EMPTY, of } from 'rxjs';
import { App } from './app';
import { WhatsAppService } from './services/whatsapp.service';

describe('App', () => {
  const api = {
    getStatus: vi.fn(),
    sendMessage: vi.fn(),
    events: vi.fn(() => EMPTY),
  };

  beforeEach(async () => {
    api.getStatus.mockReturnValue(of({ status: 'awaiting_qr', qrDataUrl: 'data:image/png;base64,cXI=' }));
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
});
