import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WhatsAppMessageDto, WhatsAppStatusDto } from './dto/whatsapp.dto';
import { WhatsAppService } from './services/whatsapp.service';

@Component({
  selector: 'app-root',
  imports: [FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly whatsApp = inject(WhatsAppService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly status = signal<WhatsAppStatusDto | null>(null);
  protected readonly loading = signal(false);
  protected readonly sending = signal(false);
  protected readonly statusError = signal('');
  protected readonly sendError = signal('');
  protected readonly sendResult = signal('');
  protected readonly receivedMessages = signal<WhatsAppMessageDto[]>([]);
  protected readonly statusLabel = computed(() => {
    switch (this.status()?.status) {
      case 'awaiting_qr': return 'Aguardando leitura do QR Code';
      case 'connecting': return 'Conectando...';
      case 'connected': return 'Conectado';
      case 'disconnected': return 'Desconectado';
      case 'logged_out': return 'Sessão encerrada na API';
      default: return 'Iniciando...';
    }
  });

  protected recipient = '';
  protected messageText = '';

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

    this.refreshStatus();
    const events = this.whatsApp.events().subscribe((event) => {
      if (event.type === 'status') this.refreshStatus();
      if (event.type === 'message') {
        this.receivedMessages.update((items) => [event.data, ...items].slice(0, 20));
      }
    });
    this.destroyRef.onDestroy(() => events.unsubscribe());
  }

  protected refreshStatus(): void {
    this.loading.set(true);
    this.whatsApp.getStatus().subscribe({
      next: (status) => {
        this.status.set(status);
        this.statusError.set('');
        this.loading.set(false);
      },
      error: () => {
        this.status.set(null);
        this.statusError.set('Não foi possível acessar a API. Inicie o projeto testetechchefbaileys na porta 3000.');
        this.loading.set(false);
      },
    });
  }

  protected sendMessage(): void {
    if (this.status()?.status !== 'connected' || this.sending()) return;
    this.sending.set(true);
    this.sendError.set('');
    this.sendResult.set('');

    this.whatsApp.sendMessage({ to: this.recipient.trim(), text: this.messageText.trim() }).subscribe({
      next: () => {
        this.sendResult.set('Mensagem enviada.');
        this.messageText = '';
        this.sending.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.sendError.set(error.error?.error || 'Não foi possível enviar a mensagem.');
        this.sending.set(false);
      },
    });
  }
}
