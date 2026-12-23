import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { SendWhatsAppMessageDto, SentWhatsAppMessageDto, WhatsAppEvent, WhatsAppMessageDto, WhatsAppStatusDto, WhatsAppConnectionStatus } from '../dto/whatsapp.dto';

const API_URL = 'http://127.0.0.1:3000/api/whatsapp';

@Injectable({ providedIn: 'root' })
export class WhatsAppService {
  private readonly http = inject(HttpClient);

  getStatus(): Observable<WhatsAppStatusDto> {
    return this.http.get<WhatsAppStatusDto>(`${API_URL}/status`);
  }

  sendMessage(message: SendWhatsAppMessageDto): Observable<SentWhatsAppMessageDto> {
    return this.http.post<SentWhatsAppMessageDto>(`${API_URL}/messages`, message);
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
      return () => source.close();
    });
  }
}
