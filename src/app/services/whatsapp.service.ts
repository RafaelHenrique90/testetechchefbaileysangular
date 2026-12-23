import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ImportedContactsDto, SendWhatsAppMessageDto, SentWhatsAppMessageDto, SyncedContactsDto, WhatsAppConversationDto, WhatsAppEvent, WhatsAppMessageDto, WhatsAppStickerDto, WhatsAppStickerSyncStatusDto, WhatsAppStatusDto, WhatsAppConnectionStatus } from '../dto/whatsapp.dto';

const API_URL = 'http://127.0.0.1:3000/api/whatsapp';

@Injectable({ providedIn: 'root' })
export class WhatsAppService {
  private readonly http = inject(HttpClient);

  getStatus(): Observable<WhatsAppStatusDto> {
    return this.http.get<WhatsAppStatusDto>(`${API_URL}/status`);
  }

  getConversations(): Observable<WhatsAppConversationDto[]> {
    return this.http.get<WhatsAppConversationDto[]>(`${API_URL}/conversations`);
  }

  syncContacts(): Observable<SyncedContactsDto> {
    return this.http.post<SyncedContactsDto>(`${API_URL}/contacts/sync`, {});
  }

  importContacts(file: File): Observable<ImportedContactsDto> {
    return this.http.post<ImportedContactsDto>(`${API_URL}/contacts/import`, file,
      { headers: { 'Content-Type': 'text/vcard' } });
  }

  getMessages(jid: string): Observable<WhatsAppMessageDto[]> {
    return this.http.get<WhatsAppMessageDto[]>(`${API_URL}/conversations/${encodeURIComponent(jid)}/messages`);
  }

  sendMessage(message: SendWhatsAppMessageDto): Observable<SentWhatsAppMessageDto> {
    return this.http.post<SentWhatsAppMessageDto>(`${API_URL}/messages`, message);
  }

  sendAudio(to: string, audio: Blob): Observable<SentWhatsAppMessageDto> {
    return this.http.post<SentWhatsAppMessageDto>(
      `${API_URL}/messages/audio?to=${encodeURIComponent(to)}`, audio,
      { headers: { 'Content-Type': audio.type || 'audio/webm' } }
    );
  }

  sendVisual(to: string, image: File, kind: 'image' | 'sticker'): Observable<SentWhatsAppMessageDto> {
    return this.http.post<SentWhatsAppMessageDto>(
      `${API_URL}/messages/${kind}?to=${encodeURIComponent(to)}`, image,
      { headers: { 'Content-Type': image.type || 'image/png' } }
    );
  }

  getStickers(): Observable<WhatsAppStickerDto[]> {
    return this.http.get<WhatsAppStickerDto[]>(`${API_URL}/stickers`);
  }

  getStickerSyncStatus(): Observable<WhatsAppStickerSyncStatusDto> {
    return this.http.get<WhatsAppStickerSyncStatusDto>(`${API_URL}/stickers/sync-status`);
  }

  syncStickers(): Observable<{ stickers: WhatsAppStickerDto[]; status: WhatsAppStickerSyncStatusDto }> {
    return this.http.post<{ stickers: WhatsAppStickerDto[]; status: WhatsAppStickerSyncStatusDto }>(
      `${API_URL}/stickers/sync`, {}
    );
  }

  stickerUrl(sticker: WhatsAppStickerDto): string {
    return `${API_URL}/stickers/${encodeURIComponent(sticker.id)}/image`;
  }

  sendSavedSticker(to: string, sticker: WhatsAppStickerDto): Observable<SentWhatsAppMessageDto> {
    return this.http.post<SentWhatsAppMessageDto>(
      `${API_URL}/stickers/${encodeURIComponent(sticker.id)}/send?to=${encodeURIComponent(to)}`, {}
    );
  }

  visualUrl(message: WhatsAppMessageDto): string {
    return `${API_URL}/conversations/${encodeURIComponent(message.jid)}/messages/${encodeURIComponent(message.id)}/visual?fromMe=${message.fromMe ? '1' : '0'}&kind=${message.kind}`;
  }

  audioUrl(message: WhatsAppMessageDto): string {
    return `${API_URL}/conversations/${encodeURIComponent(message.jid)}/messages/${encodeURIComponent(message.id)}/audio?fromMe=${message.fromMe ? '1' : '0'}`;
  }

  events(): Observable<WhatsAppEvent> {
    return new Observable<WhatsAppEvent>((subscriber) => {
      const source = new EventSource(`${API_URL}/events`);
      source.addEventListener('status', (event: MessageEvent) => {
        subscriber.next({ type: 'status', data: JSON.parse(event.data) as { status: WhatsAppConnectionStatus } });
      });
      source.addEventListener('message', (event: MessageEvent) => {
        subscriber.next({ type: 'message', data: JSON.parse(event.data) as WhatsAppMessageDto });
      });
      source.addEventListener('sync', () => {
        subscriber.next({ type: 'sync', data: {} });
      });
      return () => source.close();
    });
  }
}
