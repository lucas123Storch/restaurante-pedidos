// src/types/auth.ts
export type UserRole = 'admin' | 'garcom' | 'setor';

export interface UserDoc {
  role: UserRole;
  name?: string;
  email?: string;
  sectorId?: string; // opcional, útil quando role === 'setor'
  isActive?: boolean;
}
