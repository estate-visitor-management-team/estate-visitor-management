
export type UserRole = 'resident' | 'security' | 'admin';

export type ApiUserRole = 'ADMIN' | 'RESIDENT' | 'SECURITY';

export type AppUser = {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  phone: string;
  estateId: string;
  houseId?: string | null;
  houseNumber?: string | null;
  staffId?: string | null;
};

export type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  mustChangePassword: boolean;
  user: {
    id: string;
    role: ApiUserRole;
  };
};

export type AuthMeResponse = {
  user: {
    id: string;
    estateId: string;
    role: ApiUserRole;
    fullName: string;
    username: string;
    phone: string;
    staffId: string | null;
    mustChangePassword: boolean;
    houseId: string | null;
    houseNumber: string | null;
  };
};

export type EstateRegistrationInput = {
  estateName: string;
  fullName: string;
  username: string;
  phone: string;
  password: string;
};

export type EstateRegistrationResponse = {
  ok: boolean;
  message: string;
  estate: {
    id: string;
    name: string;
  };
  user: {
    id: string;
    fullName: string;
    username: string;
    role: 'ADMIN';
  };
};

export type AdminDashboard = {
  estateId: string;
  estateName: string;
  houses: number;
  residents: number;
  securityOfficers: number;
  visitorsToday: number;
  currentlyInside: number;
  pendingApprovals: number;
  visitorsExitedToday: number;
};

export type House = {
  id: string;
  houseNumber: string;
  description: string | null;
  active: boolean;
};

export type AdminUser = {
  id: string;
  role: ApiUserRole;
  fullName: string;
  username: string;
  phone: string;
  staffId: string | null;
  active: boolean;
  mustChangePassword: boolean;
  houseId: string | null;
  houseNumber: string | null;
};

export type CreateHouseInput = {
  houseNumber: string;
  description?: string;
};

export type CreateUserInput = {
  role: 'RESIDENT' | 'SECURITY';
  fullName: string;
  username: string;
  phone: string;
  houseId?: string;
  staffId?: string;
  temporaryPassword: string;
};

export type VisitStatus =
  | 'EXPECTED'
  | 'AWAITING_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'INSIDE'
  | 'EXIT_REQUESTED'
  | 'EXITED'
  | 'COMPLETED'
  | 'EXPIRED';

export type Visitor = {
  id: string;
  fullName: string;
  phone: string;
  purpose: string;
  expectedAt: string;
  additionalInfo?: string | null;

  houseNumber: string;
  residentName: string;
  residentPhone: string;

  status: VisitStatus;
  entryToken?: string;
  exitToken?: string;

  createdAt: string;
  entryAt?: string | null;
  exitAt?: string | null;

  entryOfficer?: string | null;
  exitOfficer?: string | null;
  residentAcknowledged?: boolean;
};