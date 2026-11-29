export type BookingRequest = {
  id: number;
  category: string;
  arrival: string;
  departure: string;
  adults: number;
  children: number;
  babies: number;
  separate_beds: boolean;
  accessible: boolean;
  name: string;
  phone: string | null;
  email: string | null;
  wishes: string | null;
  status: BookingStatus;
};

export type BookingStatus = 'offen' | 'bestaetigt' | 'abgelehnt';

export type CallbackStatus = 'offen' | 'erledigt' | 'nicht_erreicht';

export type Callback = {
  id: number;
  created_at: string;
  name: string;
  phone: string;
  concern: string;
  reachable: string | null;
  status: CallbackStatus;
};
