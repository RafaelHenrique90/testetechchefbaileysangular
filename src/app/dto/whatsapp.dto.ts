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
  message: WhatsAppMessageDto | null;
}

export interface WhatsAppMessageDto {
  id: string;
  jid: string;
  fromMe: boolean;
  text: string;
  kind: 'text' | 'image' | 'video' | 'audio' | 'document' | 'sticker' | 'other';
  timestamp: string;
  audioAvailable: boolean;
  audioMimeType: string | null;
  visualAvailable: boolean;
  visualMimeType: string | null;
}

export interface WhatsAppConversationDto {
  id: string;
  name: string;
  phone: string | null;
  lastMessage: string | null;
  updatedAt: string | null;
}

export interface ImportedContactsDto {
  found: number;
  matched: number;
  imported: number;
}

export type WhatsAppEvent =
  | { type: 'status'; data: { status: WhatsAppConnectionStatus } }
  | { type: 'message'; data: WhatsAppMessageDto }
  | { type: 'sync'; data: Record<string, never> };
