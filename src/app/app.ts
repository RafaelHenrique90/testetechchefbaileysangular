import { DatePipe, isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, PLATFORM_ID, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { WhatsAppConversationDto, WhatsAppMessageDto, WhatsAppStickerDto, WhatsAppStickerSyncStatusDto, WhatsAppStatusDto } from './dto/whatsapp.dto';
import { WhatsAppService } from './services/whatsapp.service';

@Component({
  selector: 'app-root',
  imports: [FormsModule, DatePipe],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly whatsApp = inject(WhatsAppService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly messageList = viewChild<ElementRef<HTMLDivElement>>('messageList');
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private mediaStream: MediaStream | null = null;
  private destroyed = false;

  protected readonly status = signal<WhatsAppStatusDto | null>(null);
  protected readonly loading = signal(false);
  protected readonly sending = signal(false);
  protected readonly sendingAudio = signal(false);
  protected readonly sendingVisual = signal(false);
  protected readonly stickers = signal<WhatsAppStickerDto[]>([]);
  protected readonly showStickers = signal(false);
  protected readonly loadingStickers = signal(false);
  protected readonly syncingStickers = signal(false);
  protected readonly stickerError = signal('');
  protected readonly stickerSyncStatus = signal<WhatsAppStickerSyncStatusDto | null>(null);
  protected readonly stickerSyncLabel = computed(() => {
    const sync = this.stickerSyncStatus();
    if (!sync) return '';
    const available = this.stickers().filter((sticker) => sticker.favorite).length;
    if (available) return `${available} favorita(s) na galeria.`;
    if (!sync.observed) return 'Nenhuma alteração de favoritas chegou à API nesta sessão.';
    if (sync.lastResult === 'download_failed') return 'Favorita recebida, mas o download falhou.';
    if (sync.lastResult === 'unsupported_media' || sync.lastResult === 'metadata_missing')
      return 'Favorita recebida sem mídia que a API consiga baixar.';
    if (sync.lastResult === 'invalid_webp') return 'Favorita recebida com arquivo inválido.';
    return `${sync.saved} figurinha(s) favorita(s) baixada(s) nesta sessão.`;
  });
  protected readonly selectedImage = signal<File | null>(null);
  protected readonly imagePreviewUrl = signal<string | null>(null);
  protected readonly imageError = signal('');
  protected readonly startingRecording = signal(false);
  protected readonly recording = signal(false);
  protected readonly recordedAudio = signal<Blob | null>(null);
  protected readonly audioPreviewUrl = signal<string | null>(null);
  protected readonly audioError = signal('');
  protected readonly statusError = signal('');
  protected readonly chatError = signal('');
  protected readonly importingContacts = signal(false);
  protected readonly syncingContacts = signal(false);
  protected readonly contactSyncMessage = signal('');
  protected readonly contactSyncError = signal('');
  protected readonly contactImportMessage = signal('');
  protected readonly contactImportError = signal('');
  protected readonly sendError = signal('');
  protected readonly conversations = signal<WhatsAppConversationDto[]>([]);
  protected readonly messages = signal<WhatsAppMessageDto[]>([]);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly selectedConversation = computed(() =>
    this.conversations().find((conversation) => conversation.id === this.selectedId()) ?? null
  );
  protected readonly filteredConversations = computed(() => {
    const term = this.search().trim().toLocaleLowerCase();
    return term
      ? this.conversations().filter((item) =>
          `${item.name} ${item.phone ?? ''}`.toLocaleLowerCase().includes(term))
      : this.conversations();
  });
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

  protected messageText = '';

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

    this.refreshStatus();
    const events = this.whatsApp.events().subscribe((event) => {
      if (event.type === 'status') this.refreshStatus();
      if (event.type === 'message') {
        if (event.data.jid === this.selectedId()) this.addMessage(event.data);
        this.scheduleRefresh();
      }
      if (event.type === 'sync') this.scheduleRefresh();
    });
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      events.unsubscribe();
      if (this.refreshTimer) clearTimeout(this.refreshTimer);
      this.discardRecording();
      this.clearSelectedImage();
    });
  }

  protected refreshStatus(): void {
    this.loading.set(true);
    this.whatsApp.getStatus().subscribe({
      next: (status) => {
        this.status.set(status);
        this.statusError.set('');
        this.loading.set(false);
        if (status.status === 'connected') {
          this.loadConversations();
          if (this.showStickers()) this.refreshStickers();
        } else {
          if (this.recording() || this.recordedAudio()) this.discardRecording();
          this.clearSelectedImage();
          this.conversations.set([]);
          this.messages.set([]);
          this.stickers.set([]);
          this.stickerSyncStatus.set(null);
          this.showStickers.set(false);
          this.selectedId.set(null);
        }
      },
      error: () => {
        this.status.set(null);
        this.statusError.set('Não foi possível acessar a API. Inicie o projeto testetechchefbaileys na porta 3000.');
        this.loading.set(false);
      },
    });
  }

  protected selectConversation(conversation: WhatsAppConversationDto): void {
    if (this.selectedId() === conversation.id) return;
    if (this.recording() || this.startingRecording() || this.sendingAudio() || this.sendingVisual()) return;
    this.clearRecordedAudio();
    this.clearSelectedImage();
    this.selectedId.set(conversation.id);
    this.messages.set([]);
    this.sendError.set('');
    this.loadMessages(conversation.id);
  }

  protected importContacts(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file || this.importingContacts()) return;
    this.contactImportMessage.set('');
    this.contactImportError.set('');
    if (!file.name.toLowerCase().endsWith('.vcf') || file.size > 5 * 1024 * 1024) {
      this.contactImportError.set('Escolha um arquivo .vcf de até 5 MB.');
      return;
    }
    this.importingContacts.set(true);
    this.whatsApp.importContacts(file).subscribe({
      next: ({ found, imported }) => {
        this.importingContacts.set(false);
        this.contactImportMessage.set(!found ? 'Nenhum telefone válido encontrado no arquivo.'
          : imported ? `${imported} contato(s) adicionado(s) ou atualizado(s) na lista.`
          : 'Os contatos do arquivo já estavam atualizados.');
        if (imported) this.loadConversations();
      },
      error: (error: HttpErrorResponse) => {
        this.importingContacts.set(false);
        this.contactImportError.set(error.error?.error || 'Não foi possível importar os contatos.');
      },
    });
  }

  protected syncContacts(): void {
    if (this.syncingContacts() || this.status()?.status !== 'connected') return;
    this.syncingContacts.set(true);
    this.contactSyncMessage.set('');
    this.contactSyncError.set('');
    this.whatsApp.syncContacts().subscribe({
      next: ({ before, after }) => {
        this.syncingContacts.set(false);
        this.contactSyncMessage.set(after > before
          ? `${after - before} contato(s) novo(s) sincronizado(s).`
          : 'Nenhum contato novo chegou do WhatsApp. Você pode importar sua agenda em .vcf.');
        this.loadConversations();
      },
      error: (error: HttpErrorResponse) => {
        this.syncingContacts.set(false);
        this.contactSyncError.set(error.error?.error || 'Não foi possível sincronizar os contatos.');
      },
    });
  }

  protected sendMessage(): void {
    const to = this.selectedId();
    const text = this.messageText.trim();
    if (this.status()?.status !== 'connected' || this.sending() || !to || !text) return;
    this.sending.set(true);
    this.sendError.set('');

    this.whatsApp.sendMessage({ to, text }).subscribe({
      next: (sent) => {
        if (sent.message && this.selectedId() === to) this.addMessage(sent.message);
        this.messageText = '';
        this.sending.set(false);
        this.loadConversations();
      },
      error: (error: HttpErrorResponse) => {
        this.sendError.set(error.error?.error || 'Não foi possível enviar a mensagem.');
        this.sending.set(false);
      },
    });
  }

  protected messageLabel(message: WhatsAppMessageDto): string {
    if (message.text) return message.text;
    const labels: Record<WhatsAppMessageDto['kind'], string> = {
      text: '(sem texto)', image: 'Imagem', video: 'Vídeo', audio: 'Áudio',
      document: 'Documento', sticker: 'Figurinha', other: 'Mensagem não textual'
    };
    return labels[message.kind];
  }

  protected audioUrl(message: WhatsAppMessageDto): string {
    return this.whatsApp.audioUrl(message);
  }

  protected visualUrl(message: WhatsAppMessageDto): string {
    return this.whatsApp.visualUrl(message);
  }

  protected stickerUrl(sticker: WhatsAppStickerDto): string {
    return this.whatsApp.stickerUrl(sticker);
  }

  protected toggleStickers(): void {
    this.showStickers.update((visible) => !visible);
    if (this.showStickers()) this.refreshStickers();
  }

  protected refreshStickers(): void {
    this.loadStickers();
    this.whatsApp.getStickerSyncStatus().subscribe({
      next: (status) => this.stickerSyncStatus.set(status),
      error: () => this.stickerSyncStatus.set(null),
    });
  }

  protected syncStickers(): void {
    if (this.syncingStickers() || this.status()?.status !== 'connected') return;
    this.syncingStickers.set(true);
    this.stickerError.set('');
    this.whatsApp.syncStickers().subscribe({
      next: ({ stickers, status }) => {
        this.stickers.set(stickers);
        this.stickerSyncStatus.set(status);
        this.syncingStickers.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.syncingStickers.set(false);
        this.stickerError.set(error.error?.error || 'Não foi possível sincronizar as favoritas.');
      },
    });
  }

  protected sendSavedSticker(sticker: WhatsAppStickerDto): void {
    const to = this.selectedId();
    if (!to || this.status()?.status !== 'connected' || this.sendingVisual()) return;
    this.sendingVisual.set(true);
    this.stickerError.set('');
    this.whatsApp.sendSavedSticker(to, sticker).subscribe({
      next: (sent) => {
        this.sendingVisual.set(false);
        if (sent.message && this.selectedId() === to) this.addMessage(sent.message);
        this.loadConversations();
      },
      error: (error: HttpErrorResponse) => {
        this.sendingVisual.set(false);
        this.stickerError.set(error.error?.error || 'Não foi possível enviar a figurinha.');
      },
    });
  }

  protected selectImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const image = input.files?.[0] ?? null;
    input.value = '';
    this.clearSelectedImage();
    if (!image) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type)) {
      this.imageError.set('Escolha uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (image.size > 10 * 1024 * 1024) {
      this.imageError.set('A imagem deve ter até 10 MB.');
      return;
    }
    this.imageError.set('');
    this.selectedImage.set(image);
    this.imagePreviewUrl.set(URL.createObjectURL(image));
  }

  protected discardImage(): void {
    if (!this.sendingVisual()) this.clearSelectedImage();
  }

  protected sendVisual(kind: 'image' | 'sticker'): void {
    const to = this.selectedId();
    const image = this.selectedImage();
    if (!to || !image || this.status()?.status !== 'connected' || this.sendingVisual()) return;
    this.sendingVisual.set(true);
    this.imageError.set('');
    this.whatsApp.sendVisual(to, image, kind).subscribe({
      next: (sent) => {
        this.sendingVisual.set(false);
        this.clearSelectedImage();
        if (sent.message && this.selectedId() === to) this.addMessage(sent.message);
        this.loadConversations();
      },
      error: (error: HttpErrorResponse) => {
        this.sendingVisual.set(false);
        this.imageError.set(error.error?.error || 'Não foi possível enviar a imagem.');
      },
    });
  }

  protected async startRecording(): Promise<void> {
    const jid = this.selectedId();
    if (!jid || this.recording() || this.startingRecording() || this.sendingAudio()) return;
    this.audioError.set('');
    this.clearRecordedAudio();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.audioError.set('Este navegador não oferece gravação de áudio.');
      return;
    }
    this.startingRecording.set(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaStream = stream;
      if (this.destroyed || this.selectedId() !== jid) {
        this.releaseMicrophone();
        return;
      }
      const mimeType = ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/mp4']
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      const chunks: Blob[] = [];
      this.mediaRecorder = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        this.mediaRecorder = null;
        this.releaseMicrophone();
        this.recording.set(false);
        if (this.destroyed) return;
        const audio = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (!audio.size) {
          this.audioError.set('A gravação ficou vazia. Tente novamente.');
          return;
        }
        this.recordedAudio.set(audio);
        this.audioPreviewUrl.set(URL.createObjectURL(audio));
      };
      recorder.addEventListener('error', () => {
        this.audioError.set('Não foi possível gravar o áudio.');
        this.discardRecording();
      });
      recorder.start();
      this.recording.set(true);
    } catch {
      this.mediaRecorder = null;
      this.releaseMicrophone();
      this.audioError.set('Não foi possível acessar o microfone. Confira a permissão do navegador.');
    } finally {
      this.startingRecording.set(false);
    }
  }

  protected stopRecording(): void {
    if (this.mediaRecorder?.state === 'recording') this.mediaRecorder.stop();
  }

  protected discardRecording(): void {
    if (this.mediaRecorder) {
      this.mediaRecorder.onstop = null;
      if (this.mediaRecorder.state !== 'inactive') this.mediaRecorder.stop();
      this.mediaRecorder = null;
    }
    this.releaseMicrophone();
    this.recording.set(false);
    this.clearRecordedAudio();
  }

  protected sendRecordedAudio(): void {
    const to = this.selectedId();
    const audio = this.recordedAudio();
    if (!to || !audio || this.status()?.status !== 'connected' || this.sendingAudio()) return;
    if (audio.size > 10 * 1024 * 1024) {
      this.audioError.set('A gravação passou de 10 MB. Grave um áudio mais curto.');
      return;
    }
    this.sendingAudio.set(true);
    this.audioError.set('');
    this.whatsApp.sendAudio(to, audio).subscribe({
      next: (sent) => {
        this.sendingAudio.set(false);
        this.clearRecordedAudio();
        if (sent.message && this.selectedId() === to) this.addMessage(sent.message);
        this.loadConversations();
      },
      error: (error: HttpErrorResponse) => {
        this.sendingAudio.set(false);
        this.audioError.set(error.error?.error || 'Não foi possível enviar o áudio.');
      },
    });
  }

  private releaseMicrophone(): void {
    this.mediaStream?.getTracks().forEach((track) => track.stop());
    this.mediaStream = null;
  }

  private clearRecordedAudio(): void {
    const url = this.audioPreviewUrl();
    if (url) URL.revokeObjectURL(url);
    this.audioPreviewUrl.set(null);
    this.recordedAudio.set(null);
  }

  private clearSelectedImage(): void {
    const url = this.imagePreviewUrl();
    if (url) URL.revokeObjectURL(url);
    this.imagePreviewUrl.set(null);
    this.selectedImage.set(null);
  }

  private loadConversations(): void {
    this.whatsApp.getConversations().subscribe({
      next: (conversations) => {
        const previous = this.selectedConversation();
        this.conversations.set(conversations);
        if (previous && !conversations.some((item) => item.id === previous.id)) {
          const replacement = conversations.find((item) =>
            previous.phone && item.phone === previous.phone);
          this.selectedId.set(replacement?.id ?? null);
          if (replacement) this.loadMessages(replacement.id);
          else this.messages.set([]);
        }
        this.chatError.set('');
      },
      error: () => this.chatError.set('Não foi possível carregar os contatos.'),
    });
  }

  private loadMessages(jid: string): void {
    this.whatsApp.getMessages(jid).subscribe({
      next: (messages) => {
        if (this.selectedId() === jid) {
          this.messages.set(messages);
          this.scrollToLatest();
        }
        this.chatError.set('');
      },
      error: () => this.chatError.set('Não foi possível carregar as mensagens.'),
    });
  }

  private loadStickers(): void {
    if (this.loadingStickers()) return;
    this.loadingStickers.set(true);
    this.stickerError.set('');
    this.whatsApp.getStickers().subscribe({
      next: (stickers) => {
        this.stickers.set(stickers);
        this.loadingStickers.set(false);
      },
      error: () => {
        this.loadingStickers.set(false);
        this.stickerError.set('Não foi possível carregar as figurinhas.');
      },
    });
  }

  private addMessage(message: WhatsAppMessageDto): void {
    this.messages.update((items) => {
      const index = items.findIndex((item) =>
        item.id === message.id && item.fromMe === message.fromMe);
      const updated = [...items];
      if (index >= 0) updated[index] = message;
      else updated.push(message);
      return updated.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    });
    this.scrollToLatest();
  }

  private scrollToLatest(): void {
    setTimeout(() => {
      const element = this.messageList()?.nativeElement;
      if (element) element.scrollTop = element.scrollHeight;
    });
  }

  private scheduleRefresh(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      if (this.status()?.status !== 'connected') return;
      this.loadConversations();
      if (this.showStickers()) this.refreshStickers();
      const jid = this.selectedId();
      if (jid) this.loadMessages(jid);
    }, 300);
  }
}
