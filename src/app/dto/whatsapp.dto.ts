export type WhatsAppConnectionStatus = 'starting' | 'connecting' | 'awaiting_qr' | 'connected' | 'disconnected' | 'logged_out';

export interface WhatsAppStatusDto {
  status: WhatsAppConnectionStatus;
  qrDataUrl: string | null;
}

export interface SendWhatsAppMessageDto {
  to: string;
  text: string;
}

export interface SentWhatsAppMessageDto {
  id: string | null;
  to: string;
}

export interface WhatsAppMessageDto {
  id: string | null;
  from: string;
  text: string;
  receivedAt: string;
}

export type WhatsAppEvent =
  | { type: 'status'; data: { status: WhatsAppConnectionStatus } }
  | { type: 'message'; data: WhatsAppMessageDto };
