import type { ApiClient } from "../base/ApiClient";
import {
  normalizeOrganizationAuditLogItem,
  type OrganizationAuditLogItem,
  type OrganizationAuditLogsPagination,
  type CreateEventRequest,
} from "../organizer/OrganizerService";
import type { Event } from "@/interfaces/event";
import type { LoginResponse } from "../user/UserService";

const ADMIN_AUDIT_LOGS_PATH =
  "/api/v1/organizations/admin/audit-logs";

const ADMIN_ORGANIZATIONS_PATH = "/api/v1/admin/organizations";

const ADMIN_USERS_PATH = "/api/v1/admin/users";

const ADMIN_USER_ACTIVITY_PATH = "/api/v1/admin/user-activity";

const ADMIN_EVENTS_PATH = "/api/v1/admin/events";

// ──────────────── Eventos em destaque (carrossel da home) ────────────────

/** Item do carrossel de destaque (payload enxuto do backend). */
export interface AdminFeaturedEvent {
  id: string;
  name: string;
  slug: string | null;
  bannerUrl: string | null;
  city: string | null;
  state: string | null;
  locationName: string | null;
  status: string;
  eventDate: string | null;
  registrationStartDate: string | null;
  registrationEndDate: string | null;
  featuredOrder: number | null;
}

/** Item da lista de eventos do picker "Adicionar evento de destaque". */
export interface AdminPickerEvent {
  id: string;
  name: string;
  bannerUrl: string | null;
  city: string | null;
  state: string | null;
  status: string;
  eventDate: string | null;
  registrationStartDate: string | null;
  registrationEndDate: string | null;
  /** != null quando o evento JÁ está em destaque (botão vira "Já em destaque"). */
  featuredOrder: number | null;
}

// ──────────────── User activity (cliente final + anônimo) ────────────────

export const USER_ACTIVITY_CATEGORIES = [
  "PAGE_VIEW",
  "CLICK",
  "API",
  "AUTH",
  "CHECKOUT",
  "PROFILE",
  "COMPLIANCE",
  "OTHER",
] as const;
export type AdminUserActivityCategory =
  (typeof USER_ACTIVITY_CATEGORIES)[number];

export const USER_ACTIVITY_SOURCES = ["FRONTEND", "BACKEND", "WEBHOOK"] as const;
export type AdminUserActivitySource = (typeof USER_ACTIVITY_SOURCES)[number];

export interface AdminUserActivityUser {
  id: string;
  fullName: string;
  email: string;
  accountType?: string | null;
  avatarUrl?: string | null;
}

/**
 * Item do `UserActivityLog` (endpoint `/admin/user-activity`). Anônimo =
 * `userId`/`user` null — o ResponseCompressionInterceptor dropa chaves null
 * do payload, então TODO campo anulável pode chegar AUSENTE.
 */
export interface AdminUserActivityItem {
  id: string;
  userId: string | null;
  user: AdminUserActivityUser | null;
  sessionId: string | null;
  ip: string | null;
  userAgent: string | null;
  source: string;
  category: string;
  action: string;
  path: string | null;
  referrer: string | null;
  metadata?: Record<string, unknown> | null;
  occurredAt: string;
}

/** Contadores agregados de organizações (`GET /admin/organizations/stats`). */
export interface AdminOrganizationStats {
  organizersWithEvents: number;
  organizersWithoutEvents: number;
}

/** Métricas agregadas do dashboard (`GET /admin/user-activity/stats`). */
export interface AdminUserActivityStats {
  range: { from: string; to: string };
  totals: {
    events: number;
    uniqueUsers: number;
    uniqueSessions: number;
    anonymousEvents: number;
    /** Views da página pública de evento (action `page:event`) no período. */
    eventPageViews: number;
    /** Pagamentos confirmados (action `order.paid`) no período. */
    paymentsConfirmed: number;
    /** Centavos: valor cobrado ÷ pedidos pagos (sem gratuito/voucher/estorno) no período. */
    averageTicket: number;
    /** Centavos: soma do valor cobrado dos pedidos pagos (mesma base do ticket médio) no período. */
    totalPaid: number;
    /** Compradores com 2+ pedidos pagos desde sempre (ignora os filtros). */
    repeatBuyers: number;
  };
  /** Pedidos pagos por forma de pagamento (PIX, CREDIT_CARD…) no período. */
  byPaymentMethod: Array<{ method: string; count: number }>;
  byCategory: Array<{ category: string; count: number }>;
  bySource: Array<{ source: string; count: number }>;
  topActions: Array<{ action: string; count: number }>;
  /** Série diária esparsa (`day` = YYYY-MM-DD UTC) — dias sem evento são omitidos. */
  perDay: Array<{ day: string; count: number }>;
  /** Views da página de evento por dia (esparsa, mesmo formato de `perDay`). */
  viewsPerDay: Array<{ day: string; count: number }>;
}

/**
 * Etapa do funil de compra (`GET /admin/user-activity/funnel`). Ordem
 * canônica garantida pelo backend: page:event → order.reserve →
 * order.billing-address → order.pay → order.paid.
 */
export interface AdminPurchaseFunnelStage {
  action: string;
  /** Contagem bruta de ações (cada clique/tentativa conta). */
  total: number;
  /** Sessões/usuários únicos que chegaram na etapa — base do funil. */
  unique: number;
}

export interface AdminPurchaseFunnel {
  range: { from: string; to: string };
  eventId: string | null;
  stages: AdminPurchaseFunnelStage[];
}

export interface AdminAuditOrganization {
  id: string;
  name?: string;
  tradeName?: string;
  document?: string | null;
  logoUrl?: string | null;
  email?: string | null;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  memberCount?: number;
  eventCount?: number;
}

export interface AdminAuditChangeDetail {
  field: string;
  fieldLabel?: string;
  oldValue: unknown;
  newValue: unknown;
}

/** Item da listagem admin conforme `integracao-admin-audit-logs.md`. */
export interface AdminAuditLogItem extends OrganizationAuditLogItem {
  organizationId?: string;
  organizationName?: string;
  organizationEmail?: string | null;
  organization?: AdminAuditOrganization | null;
  kind?: string | null;
  editedFields?: string | null;
  changeDetails?: AdminAuditChangeDetail[] | null;
  storedAction?: string;
}

function parseOrganization(
  raw: unknown
): AdminAuditOrganization | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id : "";
  if (!id) return null;
  const name =
    typeof o.name === "string"
      ? o.name
      : typeof o.organization_name === "string"
        ? o.organization_name
        : typeof o.organizationName === "string"
          ? o.organizationName
          : undefined;
  const tradeName =
    typeof o.tradeName === "string"
      ? o.tradeName
      : typeof o.trade_name === "string"
        ? o.trade_name
        : undefined;
  const document =
    typeof o.document === "string"
      ? o.document
      : o.document === null
        ? null
        : undefined;
  const logoUrl =
    typeof o.logoUrl === "string"
      ? o.logoUrl
      : typeof o.logo_url === "string"
        ? o.logo_url
        : o.logoUrl === null || o.logo_url === null
          ? null
          : undefined;
  const emailRaw = o.email ?? o.organization_email ?? o.organizationEmail;
  const email =
    typeof emailRaw === "string"
      ? emailRaw
      : emailRaw === null
        ? null
        : undefined;
  const phone =
    typeof o.phone === "string" ? o.phone : o.phone === null ? null : undefined;
  const city =
    typeof o.city === "string" ? o.city : o.city === null ? null : undefined;
  const state =
    typeof o.state === "string"
      ? o.state
      : o.state === null
        ? null
        : undefined;
  const createdAt =
    typeof o.createdAt === "string"
      ? o.createdAt
      : typeof o.created_at === "string"
        ? o.created_at
        : undefined;
  const updatedAt =
    typeof o.updatedAt === "string"
      ? o.updatedAt
      : typeof o.updated_at === "string"
        ? o.updated_at
        : undefined;

  const isActive = typeof o.isActive === "boolean" ? o.isActive : undefined;

  let memberCount: number | undefined;
  let eventCount: number | undefined;
  const rawCount = o._count;
  if (rawCount && typeof rawCount === "object" && !Array.isArray(rawCount)) {
    const c = rawCount as Record<string, unknown>;
    if (typeof c.members === "number") memberCount = c.members;
    if (typeof c.events === "number") eventCount = c.events;
  }

  return {
    id,
    name,
    tradeName,
    document,
    logoUrl,
    email,
    phone,
    city,
    state,
    isActive,
    createdAt,
    updatedAt,
    memberCount,
    eventCount,
  };
}

function parseChangeDetails(raw: unknown): AdminAuditChangeDetail[] | null {
  if (!Array.isArray(raw)) return null;
  const out: AdminAuditChangeDetail[] = [];
  for (const x of raw) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const field = typeof o.field === "string" ? o.field : "";
    if (!field) continue;
    const oldValue =
      o.oldValue !== undefined
        ? o.oldValue
        : o.old !== undefined
          ? o.old
          : null;
    const newValue =
      o.newValue !== undefined
        ? o.newValue
        : o.new !== undefined
          ? o.new
          : null;
    out.push({
      field,
      fieldLabel: typeof o.fieldLabel === "string" ? o.fieldLabel : undefined,
      oldValue,
      newValue,
    });
  }
  return out.length > 0 ? out : null;
}

function normalizeAdminAuditLogItem(
  raw: Record<string, unknown>,
  index: number
): AdminAuditLogItem {
  const base = normalizeOrganizationAuditLogItem(raw, index);
  const org = parseOrganization(raw.organization);

  const organizationId =
    (typeof raw.organizationId === "string" && raw.organizationId) ||
    (typeof raw.organization_id === "string" && raw.organization_id) ||
    org?.id;

  const organizationName =
    (typeof raw.organizationName === "string" && raw.organizationName) ||
    (typeof raw.organization_name === "string" && raw.organization_name) ||
    org?.name;

  const organizationEmail =
    org != null && org.email !== undefined
      ? org.email
      : typeof raw.organizationEmail === "string"
        ? raw.organizationEmail
        : null;

  const kind =
    typeof raw.kind === "string"
      ? raw.kind
      : base.metadata &&
        typeof base.metadata.kind === "string"
        ? base.metadata.kind
        : null;

  const editedFields =
    typeof raw.editedFields === "string" ? raw.editedFields : null;

  const changeDetails = parseChangeDetails(raw.changeDetails);

  const storedAction =
    typeof raw.storedAction === "string"
      ? raw.storedAction
      : typeof raw.stored_action === "string"
        ? raw.stored_action
        : undefined;

  return {
    ...base,
    organizationId,
    organizationName,
    organizationEmail,
    organization: org,
    kind,
    editedFields,
    changeDetails,
    storedAction,
  };
}

function unwrapAuditLogsPayload(body: Record<string, unknown>): {
  items: unknown[];
  pagination: OrganizationAuditLogsPagination;
} {
  const nested =
    body.data != null &&
      typeof body.data === "object" &&
      !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : null;

  const source = nested && ("items" in nested || "pagination" in nested)
    ? nested
    : body;

  const items = Array.isArray(source.items) ? source.items : [];
  const p = source.pagination;
  const paginationObj =
    p && typeof p === "object" && !Array.isArray(p)
      ? (p as Record<string, unknown>)
      : {};

  const page = typeof paginationObj.page === "number" ? paginationObj.page : 1;
  const limit =
    typeof paginationObj.limit === "number" ? paginationObj.limit : 20;

  const pagination: OrganizationAuditLogsPagination = {
    page,
    limit,
    total: typeof paginationObj.total === "number" ? paginationObj.total : 0,
    totalPages: Math.max(
      1,
      typeof paginationObj.totalPages === "number"
        ? paginationObj.totalPages
        : 1
    ),
  };

  return { items, pagination };
}

function unwrapOrganizationsPayload(body: Record<string, unknown>): {
  items: unknown[];
  pagination: OrganizationAuditLogsPagination;
} {
  const nested =
    body.data != null &&
      typeof body.data === "object" &&
      !Array.isArray(body.data)
      ? (body.data as Record<string, unknown>)
      : null;

  const source = nested && ("items" in nested || "organizations" in nested || "pagination" in nested)
    ? nested
    : body;

  const rawItems = Array.isArray(source.organizations)
    ? source.organizations
    : Array.isArray(source.items)
      ? source.items
      : [];

  const p = source.pagination;
  const paginationObj =
    p && typeof p === "object" && !Array.isArray(p)
      ? (p as Record<string, unknown>)
      : {};

  const page = typeof paginationObj.page === "number" ? paginationObj.page : 1;
  const limit =
    typeof paginationObj.limit === "number" ? paginationObj.limit : 20;

  const pagination: OrganizationAuditLogsPagination = {
    page,
    limit,
    total: typeof paginationObj.total === "number" ? paginationObj.total : 0,
    totalPages: Math.max(
      1,
      typeof paginationObj.totalPages === "number"
        ? paginationObj.totalPages
        : 1
    ),
  };

  return { items: rawItems, pagination };
}

export interface AdminProfile {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: string;
  avatarUrl?: string | null;
}

/** Usuário (participante) na listagem admin — shape normalizado do endpoint. */
export interface AdminUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  documentNumber: string | null;
  documentType: "CPF" | "PASSPORT" | null;
  country: string | null;
  phone: string | null;
  isActive: boolean;
  createdAt: string;
  /** Ingressos (inscrições confirmadas) do participante. */
  ticketsCount: number;
}

/** Parse defensivo de um item cru do backend → AdminUser (ignora inválidos). */
function parseAdminUser(raw: unknown): AdminUser | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id : "";
  if (!id) return null;
  const str = (v: unknown): string => (typeof v === "string" ? v : "");
  const strOrNull = (v: unknown): string | null =>
    typeof v === "string" && v.length > 0 ? v : null;
  const docType = o.documentType;
  return {
    id,
    firstName: str(o.firstName),
    lastName: str(o.lastName),
    email: str(o.email),
    avatarUrl: strOrNull(o.avatarUrl),
    documentNumber: strOrNull(o.documentNumber),
    documentType:
      docType === "CPF" || docType === "PASSPORT" ? docType : null,
    country: strOrNull(o.country),
    phone: strOrNull(o.phone),
    isActive: o.isActive !== false, // default ativo se ausente
    createdAt: str(o.createdAt),
    ticketsCount:
      typeof o.ticketsCount === "number" ? o.ticketsCount : 0,
  };
}

/** Perfil completo do usuário (drawer de detalhes — form editável). */
export interface AdminUserDetail {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  gender: string | null;
  genderDetails: string | null;
  dateOfBirth: string | null;
  country: string | null;
  phone: string | null;
  reservePhone: string | null;
  documentType: "CPF" | "PASSPORT" | null;
  documentNumber: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  createdAt: string;
}

function parseAdminUserDetail(raw: unknown): AdminUserDetail | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id : "";
  if (!id) return null;
  const str = (v: unknown): string => (typeof v === "string" ? v : "");
  const sOrNull = (v: unknown): string | null =>
    typeof v === "string" && v.length > 0 ? v : null;
  const docType = o.documentType;
  return {
    id,
    firstName: str(o.firstName),
    lastName: str(o.lastName),
    email: str(o.email),
    gender: sOrNull(o.gender),
    genderDetails: sOrNull(o.genderDetails),
    dateOfBirth: sOrNull(o.dateOfBirth),
    country: sOrNull(o.country),
    phone: sOrNull(o.phone),
    reservePhone: sOrNull(o.reservePhone),
    documentType: docType === "CPF" || docType === "PASSPORT" ? docType : null,
    documentNumber: sOrNull(o.documentNumber),
    avatarUrl: sOrNull(o.avatarUrl),
    isActive: o.isActive !== false,
    createdAt: str(o.createdAt),
  };
}

/** Uma inscrição (ingresso) do usuário na tabela do drawer. */
export interface AdminUserRegistration {
  /** registrationId — usado pelos modais "Ver pedido"/"Ver ingresso". */
  id: string;
  createdAt: string;
  /** Status CRU da Registration (PENDING/CONFIRMED/CANCELLED/COMPLETED). */
  status: string;
  /** Substituída por troca de ingresso (status segue CANCELLED) → badge "Trocado". */
  voidedAt: string | null;
  eventName: string;
  orderId: string | null;
  /**
   * Subset do pagamento p/ o front resolver o status EXATAMENTE como a tela de
   * inscrições do evento (getFinalStatus: estorno/chargeback/etc).
   */
  order: {
    payment: {
      status: string | null;
      metadata: unknown;
      refundType: string | null;
    } | null;
  } | null;
}

function parseAdminUserRegistration(raw: unknown): AdminUserRegistration | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const id = typeof o.id === "string" ? o.id : "";
  if (!id) return null;
  const orderObj =
    o.order && typeof o.order === "object" && !Array.isArray(o.order)
      ? (o.order as Record<string, unknown>)
      : null;
  const payObj =
    orderObj?.payment && typeof orderObj.payment === "object" && !Array.isArray(orderObj.payment)
      ? (orderObj.payment as Record<string, unknown>)
      : null;
  return {
    id,
    createdAt: typeof o.createdAt === "string" ? o.createdAt : "",
    status: typeof o.status === "string" ? o.status : "PENDING",
    voidedAt: typeof o.voidedAt === "string" ? o.voidedAt : null,
    eventName: typeof o.eventName === "string" ? o.eventName : "",
    orderId: typeof o.orderId === "string" ? o.orderId : null,
    order: {
      payment: payObj
        ? {
            status: typeof payObj.status === "string" ? payObj.status : null,
            metadata: payObj.metadata ?? null,
            refundType: typeof payObj.refundType === "string" ? payObj.refundType : null,
          }
        : null,
    },
  };
}

export class AdminService {
  constructor(private apiClient: ApiClient) { }


  async login(data: { emailOrCpf: string; password: string; turnstileToken?: string }): Promise<{
    success: boolean;
    data?: {
      access_token: string;
      refresh_token: string;
      user: {
        id: string;
        email: string;
        firstName?: string;
        lastName?: string;
        documentNumber?: string;
        role: string;
      };
    };
    error?: string;
  }> {
    try {
      const endpoint = "/api/v1/auth/login/admin";
      const payload = {
        emailOrCpf: data.emailOrCpf,
        password: data.password,
        // Token do Cloudflare Turnstile — só vai no body quando presente, para
        // não enviar `undefined` em ambientes sem captcha configurado.
        ...(data.turnstileToken ? { turnstileToken: data.turnstileToken } : {}),
      };
      const response = await this.apiClient.post<LoginResponse>(
        endpoint,
        payload
      );
      const responseBody = response.data as LoginResponse;
      let loginData: {
        access_token: string;
        refresh_token: string;
        user: {
          id: string;
          email: string;
          firstName?: string;
          lastName?: string;
          documentNumber?: string;
          role: string;
        };
      } | null = null;

      if (responseBody?.data?.access_token && responseBody?.data?.user) {
        loginData = {
          access_token: responseBody.data.access_token,
          refresh_token: responseBody.data.refresh_token,
          user: responseBody.data.user,
        };
      } else if (responseBody?.access_token && responseBody?.user) {
        loginData = {
          access_token: responseBody.access_token,
          refresh_token: responseBody.refresh_token || "",
          user: responseBody.user,
        };
      }

      if (!loginData || !loginData.access_token || !loginData.user) {
        throw new Error(
          "Resposta do servidor não contém dados de login válidos"
        );
      }

      return {
        success: true,
        data: loginData,
      };
    } catch (error: any) {
      const fallback = "Erro ao fazer login. Tente novamente.";
      return {
        success: false,
        error:
          error?.message && !String(error.message).includes("No refresh token")
            ? error.message
            : fallback,
        data: undefined,
      };
    }
  }


  async getMe(): Promise<AdminProfile> {
    const res = await this.apiClient.get<{ data: AdminProfile } | AdminProfile>(
      "/api/v1/admin/me"
    );
    const body = res.data as any;
    return (body?.data ?? body) as AdminProfile;
  }

  async getAdminOrganizationStats(): Promise<AdminOrganizationStats> {
    const res = await this.apiClient.get<Record<string, unknown>>(
      `${ADMIN_ORGANIZATIONS_PATH}/stats`
    );
    const body = res.data as any;
    const data = body?.data ?? body;
    return {
      organizersWithEvents: Number(data?.organizersWithEvents ?? 0),
      organizersWithoutEvents: Number(data?.organizersWithoutEvents ?? 0),
    };
  }

  async getAdminOrganizations(params?: {
    page?: number;
    limit?: number;
    search?: string;
    isActive?: boolean;
  }): Promise<{
    items: AdminAuditOrganization[];
    pagination: OrganizationAuditLogsPagination;
  }> {
    const { page = 1, limit = 20, search, isActive } = params || {};
    const safeLimit = Math.min(100, Math.max(1, limit));

    const res = await this.apiClient.get<Record<string, unknown>>(
      ADMIN_ORGANIZATIONS_PATH,
      {
        params: {
          page,
          limit: safeLimit,
          ...(search?.trim() ? { search: search.trim() } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
        },
      }
    );

    const body =
      res.data && typeof res.data === "object" && !Array.isArray(res.data)
        ? (res.data as Record<string, unknown>)
        : {};

    const { items: rawItems, pagination } = unwrapOrganizationsPayload(body);

    const items: AdminAuditOrganization[] = [];
    for (const raw of rawItems) {
      const o =
        raw && typeof raw === "object" && !Array.isArray(raw)
          ? (raw as Record<string, unknown>)
          : null;
      if (!o) continue;
      const id =
        (typeof o.id === "string" && o.id) ||
        (typeof o.organization_id === "string" && o.organization_id) ||
        (typeof o.organizationId === "string" && o.organizationId) ||
        "";
      if (!id) continue;
      const parsed = parseOrganization({ ...o, id });
      if (parsed) items.push(parsed);
    }

    return {
      items,
      pagination: {
        page: pagination.page ?? page,
        limit: pagination.limit ?? safeLimit,
        total: pagination.total ?? 0,
        totalPages: Math.max(1, pagination.totalPages ?? 1),
      },
    };
  }

  /**
   * Lista/busca USUÁRIOS (participantes) para o admin. Espelha
   * `getAdminOrganizations`: paginação server-side, busca e filtro de status
   * (isActive). Tolera `data.users`/`data.items` e diferentes envelopes.
   */
  async getAdminUsers(params?: {
    page?: number;
    limit?: number;
    search?: string;
    isActive?: boolean;
  }): Promise<{
    items: AdminUser[];
    pagination: OrganizationAuditLogsPagination;
  }> {
    const { page = 1, limit = 20, search, isActive } = params || {};
    const safeLimit = Math.min(100, Math.max(1, limit));

    const res = await this.apiClient.get<Record<string, unknown>>(
      ADMIN_USERS_PATH,
      {
        params: {
          page,
          limit: safeLimit,
          ...(search?.trim() ? { search: search.trim() } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
        },
      },
    );

    const body =
      res.data && typeof res.data === "object" && !Array.isArray(res.data)
        ? (res.data as Record<string, unknown>)
        : {};
    const nested =
      body.data && typeof body.data === "object" && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : body;

    const rawItems = Array.isArray(nested.users)
      ? nested.users
      : Array.isArray(nested.items)
        ? nested.items
        : [];
    const p =
      nested.pagination && typeof nested.pagination === "object"
        ? (nested.pagination as Record<string, unknown>)
        : {};

    const items = rawItems
      .map(parseAdminUser)
      .filter((u): u is AdminUser => u !== null);

    return {
      items,
      pagination: {
        page: typeof p.page === "number" ? p.page : page,
        limit: typeof p.limit === "number" ? p.limit : safeLimit,
        total: typeof p.total === "number" ? p.total : 0,
        totalPages: Math.max(1, typeof p.totalPages === "number" ? p.totalPages : 1),
      },
    };
  }

  /** Perfil completo de um usuário (drawer de detalhes). */
  async getAdminUser(id: string): Promise<AdminUserDetail | null> {
    const res = await this.apiClient.get<Record<string, unknown>>(
      `${ADMIN_USERS_PATH}/${id}`,
    );
    const body =
      res.data && typeof res.data === "object" && !Array.isArray(res.data)
        ? (res.data as Record<string, unknown>)
        : {};
    const nested =
      body.data && typeof body.data === "object" && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : body;
    const u =
      nested.user && typeof nested.user === "object" ? nested.user : nested;
    return parseAdminUserDetail(u);
  }

  /** Ingressos (inscrições) do usuário — paginado (default 8/página, como o Figma). */
  async getAdminUserRegistrations(
    id: string,
    params?: { page?: number; limit?: number },
  ): Promise<{
    items: AdminUserRegistration[];
    pagination: OrganizationAuditLogsPagination;
  }> {
    const { page = 1, limit = 8 } = params || {};
    const safeLimit = Math.min(100, Math.max(1, limit));
    const res = await this.apiClient.get<Record<string, unknown>>(
      `${ADMIN_USERS_PATH}/${id}/registrations`,
      { params: { page, limit: safeLimit } },
    );
    const body =
      res.data && typeof res.data === "object" && !Array.isArray(res.data)
        ? (res.data as Record<string, unknown>)
        : {};
    const nested =
      body.data && typeof body.data === "object" && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : body;
    const rawItems = Array.isArray(nested.registrations)
      ? nested.registrations
      : Array.isArray(nested.items)
        ? nested.items
        : [];
    const p =
      nested.pagination && typeof nested.pagination === "object"
        ? (nested.pagination as Record<string, unknown>)
        : {};
    const items = rawItems
      .map(parseAdminUserRegistration)
      .filter((r): r is AdminUserRegistration => r !== null);
    return {
      items,
      pagination: {
        page: typeof p.page === "number" ? p.page : page,
        limit: typeof p.limit === "number" ? p.limit : safeLimit,
        total: typeof p.total === "number" ? p.total : 0,
        totalPages: Math.max(1, typeof p.totalPages === "number" ? p.totalPages : 1),
      },
    };
  }

  /**
   * Troca o ingresso de uma inscrição: o backend ANULA a inscrição e cria outra no mesmo
   * pedido com o ingresso/produtos escolhidos (sem cobrança) e envia o ingresso novo ao
   * participante. Retorna o id da inscrição nova.
   */
  async swapRegistrationTicket(
    registrationId: string,
    body: {
      ticketId: string;
      /** `variationIds` = uma opção por variação do kit; `variationId` = a primeira (legado). */
      products: Array<{ productId: string; variationIds?: string[]; variationId?: string | null }>;
    },
  ): Promise<{ registrationId: string; emailSent: boolean }> {
    const res = await this.apiClient.post<{ data?: { registrationId?: string; emailSent?: boolean } }>(
      `/api/v1/admin/registrations/${registrationId}/swap-ticket`,
      body,
    );
    return {
      registrationId: res.data?.data?.registrationId ?? "",
      emailSent: res.data?.data?.emailSent === true,
    };
  }

  /** CSV (txt separado por vírgula) dos ingressos do usuário — download via blob. */
  async exportAdminUserTickets(id: string): Promise<{ blob: Blob; filename: string }> {
    const response = await this.apiClient.get<Blob>(
      `${ADMIN_USERS_PATH}/${id}/registrations/export`,
      { params: { format: "txt" }, responseType: "blob" },
    );
    const contentDisposition =
      ((response.headers as Record<string, unknown>)["content-disposition"] as string) ?? "";
    const match = contentDisposition.match(/filename="?([^"]+)"?/);
    // Fallback SEMPRE .csv: o endpoint devolve CSV (text/csv). O `.txt` anterior
    // vazava quando o header Content-Disposition não é legível pelo JS (CORS sem
    // exposedHeaders) → o arquivo baixava como TXT.
    const filename = match?.[1] ?? `ingressos-${id.slice(0, 8)}.csv`;
    return { blob: response.data as unknown as Blob, filename };
  }

  async getAuditLogs(params?: {
    q?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
    organizationId?: string;
    userId?: string;
    /** Busca por nome (ou texto) do usuário quando não for UUID. */
    userSearch?: string;
    kind?: string;
  }): Promise<{
    items: AdminAuditLogItem[];
    pagination: OrganizationAuditLogsPagination;
  }> {
    const {
      page = 1,
      limit = 20,
      q,
      from,
      to,
      organizationId,
      userId,
      userSearch,
      kind,
    } = params || {};

    const res = await this.apiClient.get<Record<string, unknown>>(
      ADMIN_AUDIT_LOGS_PATH,
      {
        params: {
          page,
          limit,
          ...(q ? { q } : {}),
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(organizationId ? { organizationId } : {}),
          ...(userId ? { userId } : {}),
          ...(userSearch?.trim() ? { userSearch: userSearch.trim() } : {}),
          ...(kind?.trim() ? { kind: kind.trim() } : {}),
        },
      }
    );

    const body =
      res.data && typeof res.data === "object" && !Array.isArray(res.data)
        ? (res.data as Record<string, unknown>)
        : {};

    const { items: rawItems, pagination } = unwrapAuditLogsPayload(body);

    return {
      items: rawItems.map((item, i) =>
        normalizeAdminAuditLogItem(
          (item && typeof item === "object" && !Array.isArray(item)
            ? item
            : {}) as Record<string, unknown>,
          i
        )
      ),
      pagination: {
        page: pagination.page ?? page,
        limit: pagination.limit ?? limit,
        total: pagination.total ?? 0,
        totalPages: Math.max(1, pagination.totalPages ?? 1),
      },
    };
  }

  /**
   * `GET /admin/user-activity` — UserActivityLog (cliente final + anônimo),
   * paralelo ao audit-log do painel. Filtros combinados via AND; ordenação
   * fixa `occurredAt desc`; `limit` máx. 100 (cap do backend).
   */
  async getUserActivityLogs(params?: {
    q?: string;
    category?: string;
    source?: string;
    userId?: string;
    /** Substring em nome/sobrenome/email — exclui anônimos. */
    userSearch?: string;
    sessionId?: string;
    ip?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    items: AdminUserActivityItem[];
    pagination: OrganizationAuditLogsPagination;
  }> {
    const { page = 1, limit = 20, ...filters } = params || {};
    const safeLimit = Math.min(100, Math.max(1, limit));

    const res = await this.apiClient.get<Record<string, unknown>>(
      ADMIN_USER_ACTIVITY_PATH,
      {
        params: {
          page,
          limit: safeLimit,
          // Só envia filtros preenchidos — string vazia viraria filtro real
          ...Object.fromEntries(
            Object.entries(filters).filter(
              ([, v]) => typeof v === "string" && v.trim() !== ""
            )
          ),
        },
      }
    );

    const body = (res.data ?? {}) as Record<string, unknown>;
    const data = (body.data ?? body) as Record<string, unknown>;
    const rawItems = Array.isArray(data.items) ? data.items : [];
    const rawPagination = (data.pagination ?? {}) as Record<string, unknown>;

    const str = (v: unknown): string | null =>
      typeof v === "string" && v ? v : null;

    const items: AdminUserActivityItem[] = rawItems.map((raw, i) => {
      const r = (raw && typeof raw === "object" ? raw : {}) as Record<
        string,
        unknown
      >;
      const u = (r.user && typeof r.user === "object" ? r.user : null) as
        | Record<string, unknown>
        | null;
      return {
        id: str(r.id) ?? `activity-${i}`,
        userId: str(r.userId),
        user: u
          ? {
              id: str(u.id) ?? "",
              fullName: str(u.fullName) ?? "",
              email: str(u.email) ?? "",
              accountType: str(u.accountType),
              avatarUrl: str(u.avatarUrl),
            }
          : null,
        sessionId: str(r.sessionId),
        ip: str(r.ip),
        userAgent: str(r.userAgent),
        source: str(r.source) ?? "—",
        category: str(r.category) ?? "—",
        action: str(r.action) ?? "—",
        path: str(r.path),
        referrer: str(r.referrer),
        metadata:
          r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata)
            ? (r.metadata as Record<string, unknown>)
            : null,
        occurredAt: str(r.occurredAt) ?? "",
      };
    });

    const num = (v: unknown): number | null =>
      typeof v === "number" && Number.isFinite(v) ? v : null;

    return {
      items,
      pagination: {
        page: num(rawPagination.page) ?? page,
        limit: num(rawPagination.limit) ?? safeLimit,
        total: num(rawPagination.total) ?? 0,
        totalPages: Math.max(1, num(rawPagination.totalPages) ?? 1),
      },
    };
  }

  /**
   * `GET /admin/user-activity/stats` — métricas agregadas (dashboard).
   * Agregação 100% no banco; janela default de 30 dias quando sem from/to.
   */
  async getUserActivityStats(params?: {
    category?: string;
    source?: string;
    /** Restringe as métricas a um evento esportivo (metadata.eventId). */
    eventId?: string;
    from?: string;
    to?: string;
  }): Promise<AdminUserActivityStats> {
    const res = await this.apiClient.get<Record<string, unknown>>(
      `${ADMIN_USER_ACTIVITY_PATH}/stats`,
      {
        params: Object.fromEntries(
          Object.entries(params ?? {}).filter(
            ([, v]) => typeof v === "string" && v.trim() !== ""
          )
        ),
        // "Geral" agrega o histórico inteiro — o default de 15s cortava a resposta.
        timeout: 60_000,
      }
    );

    const body = (res.data ?? {}) as Record<string, unknown>;
    const data = (body.data ?? body) as Record<string, unknown>;

    const n = (v: unknown): number =>
      typeof v === "number" && Number.isFinite(v) ? v : 0;
    const s = (v: unknown): string => (typeof v === "string" ? v : "");
    const arr = (v: unknown): Record<string, unknown>[] =>
      Array.isArray(v)
        ? v.filter(
            (x): x is Record<string, unknown> =>
              !!x && typeof x === "object" && !Array.isArray(x)
          )
        : [];

    const totals = (data.totals ?? {}) as Record<string, unknown>;
    const range = (data.range ?? {}) as Record<string, unknown>;

    return {
      range: { from: s(range.from), to: s(range.to) },
      totals: {
        events: n(totals.events),
        uniqueUsers: n(totals.uniqueUsers),
        uniqueSessions: n(totals.uniqueSessions),
        anonymousEvents: n(totals.anonymousEvents),
        eventPageViews: n(totals.eventPageViews),
        paymentsConfirmed: n(totals.paymentsConfirmed),
        averageTicket: n(totals.averageTicket),
        totalPaid: n(totals.totalPaid),
        repeatBuyers: n(totals.repeatBuyers),
      },
      byPaymentMethod: arr(data.byPaymentMethod).map((g) => ({
        method: s(g.method),
        count: n(g.count),
      })),
      byCategory: arr(data.byCategory).map((g) => ({
        category: s(g.category),
        count: n(g.count),
      })),
      bySource: arr(data.bySource).map((g) => ({
        source: s(g.source),
        count: n(g.count),
      })),
      topActions: arr(data.topActions).map((g) => ({
        action: s(g.action),
        count: n(g.count),
      })),
      perDay: arr(data.perDay).map((g) => ({
        day: s(g.day),
        count: n(g.count),
      })),
      viewsPerDay: arr(data.viewsPerDay).map((g) => ({
        day: s(g.day),
        count: n(g.count),
      })),
    };
  }

  /**
   * `GET /admin/user-activity/funnel` — funil de compra (sessões únicas por
   * etapa). O backend já devolve as etapas na ordem canônica com zero-fill;
   * a normalização aqui é só defesa contra chave dropada pelo
   * ResponseCompressionInterceptor (count 0 → chave ausente).
   */
  async getUserActivityFunnel(params?: {
    eventId?: string;
    from?: string;
    to?: string;
  }): Promise<AdminPurchaseFunnel> {
    const res = await this.apiClient.get<Record<string, unknown>>(
      `${ADMIN_USER_ACTIVITY_PATH}/funnel`,
      {
        params: Object.fromEntries(
          Object.entries(params ?? {}).filter(
            ([, v]) => typeof v === "string" && v.trim() !== ""
          )
        ),
        // "Geral" agrega o histórico inteiro — o default de 15s cortava a resposta.
        timeout: 60_000,
      }
    );

    const body = (res.data ?? {}) as Record<string, unknown>;
    const data = (body.data ?? body) as Record<string, unknown>;

    const n = (v: unknown): number =>
      typeof v === "number" && Number.isFinite(v) ? v : 0;
    const s = (v: unknown): string => (typeof v === "string" ? v : "");
    const range = (data.range ?? {}) as Record<string, unknown>;
    const rawStages = Array.isArray(data.stages) ? data.stages : [];

    return {
      range: { from: s(range.from), to: s(range.to) },
      eventId: typeof data.eventId === "string" ? data.eventId : null,
      stages: rawStages
        .filter(
          (x): x is Record<string, unknown> =>
            !!x && typeof x === "object" && !Array.isArray(x)
        )
        .map((g) => ({
          action: s(g.action),
          total: n(g.total),
          unique: n(g.unique),
        })),
    };
  }

  /** Cria um evento (rascunho) em nome de uma organização. Mesmo corpo do `POST /events`. */
  async createEventForOrganization(
    organizationId: string,
    data: CreateEventRequest,
  ): Promise<Event> {
    const { data: response } = await this.apiClient.post<{ data: { event: Event } }>(
      `${ADMIN_ORGANIZATIONS_PATH}/${organizationId}/events`,
      data,
    );
    return response.data.event;
  }

  /** Taxa personalizada da organização (define o teto da taxa total do evento). */
  async getOrganizationFeeSettings(
    organizationId: string,
  ): Promise<{ customFeeEnabled?: boolean; maxTotalFeePercent?: number | null }> {
    const { data: response } = await this.apiClient.get<{
      data: {
        organization: { customFeeEnabled?: boolean; maxTotalFeePercent?: number | null };
      };
    }>(`${ADMIN_ORGANIZATIONS_PATH}/${organizationId}`);
    return response.data.organization;
  }

  async publishEvent(eventId: string): Promise<void> {
    await this.apiClient.post(`/api/v1/admin/events/${eventId}/publish`);
  }

  /**
   * Recusa um evento em revisão: status vai para `CHANGES_REQUESTED` e o motivo
   * é entregue ao organizador (tela + e-mail). O backend exige 10–1000
   * caracteres — a validação do modal deve espelhar isso para o usuário não
   * descobrir o limite só no 400.
   */
  async rejectEvent(eventId: string, reason: string): Promise<void> {
    await this.apiClient.post(`/api/v1/admin/events/${eventId}/reject`, {
      reason: reason.trim(),
    });
  }

  // ──────────────── Eventos em destaque ────────────────
  // Toda mutação (add/remove/reorder) retorna a LISTA autoritativa já reordenada
  // pelo backend, então o front só substitui o estado — sem reconciliar índices.

  /** Extrai `data.data.events` (ou `data.events`) tolerando envelopes. */
  private unwrapFeaturedList(payload: unknown): AdminFeaturedEvent[] {
    const body =
      payload && typeof payload === "object" && !Array.isArray(payload)
        ? (payload as Record<string, unknown>)
        : {};
    const nested =
      body.data && typeof body.data === "object" && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : body;
    const arr = Array.isArray(nested.events) ? nested.events : [];
    return arr
      .map((e) => this.parseFeatured(e))
      .filter((e): e is AdminFeaturedEvent => e !== null);
  }

  private parseFeatured(raw: unknown): AdminFeaturedEvent | null {
    if (!raw || typeof raw !== "object") return null;
    const e = raw as Record<string, unknown>;
    if (typeof e.id !== "string") return null;
    const s = (v: unknown) => (typeof v === "string" ? v : null);
    return {
      id: e.id,
      name: s(e.name) ?? "",
      slug: s(e.slug),
      bannerUrl: s(e.bannerUrl),
      city: s(e.city),
      state: s(e.state),
      locationName: s(e.locationName),
      status: s(e.status) ?? "",
      eventDate: s(e.eventDate),
      registrationStartDate: s(e.registrationStartDate),
      registrationEndDate: s(e.registrationEndDate),
      featuredOrder:
        typeof e.featuredOrder === "number" ? e.featuredOrder : null,
    };
  }

  /** GET — eventos em destaque na ordem do carrossel. */
  async getFeaturedEvents(): Promise<AdminFeaturedEvent[]> {
    const { data } = await this.apiClient.get(`${ADMIN_EVENTS_PATH}/featured`);
    return this.unwrapFeaturedList(data);
  }

  /** POST — adiciona ao destaque. Retorna a lista atualizada. */
  async addFeaturedEvent(eventId: string): Promise<AdminFeaturedEvent[]> {
    const { data } = await this.apiClient.post(
      `${ADMIN_EVENTS_PATH}/${eventId}/featured`,
    );
    return this.unwrapFeaturedList(data);
  }

  /** DELETE — remove do destaque. Retorna a lista atualizada. */
  async removeFeaturedEvent(eventId: string): Promise<AdminFeaturedEvent[]> {
    const { data } = await this.apiClient.delete(
      `${ADMIN_EVENTS_PATH}/${eventId}/featured`,
    );
    return this.unwrapFeaturedList(data);
  }

  /** PATCH — reordena. `orderedIds` = conjunto atual, na nova ordem. */
  async reorderFeaturedEvents(
    orderedIds: string[],
  ): Promise<AdminFeaturedEvent[]> {
    const { data } = await this.apiClient.patch(
      `${ADMIN_EVENTS_PATH}/featured/order`,
      { orderedIds },
    );
    return this.unwrapFeaturedList(data);
  }

  /**
   * Lista/busca eventos PUBLICADOS para o picker "Adicionar evento de destaque".
   * Server-side (page/limit/search), espelhando `getAdminUsers`. Reusa o endpoint
   * global `GET /admin/events` filtrando por status PUBLISHED.
   */
  async getEventsForFeaturedPicker(params?: {
    page?: number;
    limit?: number;
    search?: string;
  }): Promise<{
    items: AdminPickerEvent[];
    pagination: OrganizationAuditLogsPagination;
  }> {
    const { page = 1, limit = 20, search } = params || {};
    const safeLimit = Math.min(100, Math.max(1, limit));

    const res = await this.apiClient.get<Record<string, unknown>>(
      ADMIN_EVENTS_PATH,
      {
        params: {
          page,
          limit: safeLimit,
          status: "PUBLISHED",
          sortBy: "eventDate",
          sortOrder: "asc",
          ...(search?.trim() ? { search: search.trim() } : {}),
        },
      },
    );

    const body =
      res.data && typeof res.data === "object" && !Array.isArray(res.data)
        ? (res.data as Record<string, unknown>)
        : {};
    const nested =
      body.data && typeof body.data === "object" && !Array.isArray(body.data)
        ? (body.data as Record<string, unknown>)
        : body;

    const rawItems = Array.isArray(nested.events) ? nested.events : [];
    const p =
      nested.pagination && typeof nested.pagination === "object"
        ? (nested.pagination as Record<string, unknown>)
        : {};

    const items = rawItems
      .map((raw) => this.parsePickerEvent(raw))
      .filter((e): e is AdminPickerEvent => e !== null);

    return {
      items,
      pagination: {
        page: typeof p.page === "number" ? p.page : page,
        limit: typeof p.limit === "number" ? p.limit : safeLimit,
        total: typeof p.total === "number" ? p.total : 0,
        totalPages: Math.max(
          1,
          typeof p.totalPages === "number" ? p.totalPages : 1,
        ),
      },
    };
  }

  private parsePickerEvent(raw: unknown): AdminPickerEvent | null {
    if (!raw || typeof raw !== "object") return null;
    const e = raw as Record<string, unknown>;
    if (typeof e.id !== "string") return null;
    const s = (v: unknown) => (typeof v === "string" ? v : null);
    return {
      id: e.id,
      name: s(e.name) ?? "",
      bannerUrl: s(e.bannerUrl),
      city: s(e.city),
      state: s(e.state),
      status: s(e.status) ?? "",
      eventDate: s(e.eventDate),
      registrationStartDate: s(e.registrationStartDate),
      registrationEndDate: s(e.registrationEndDate),
      featuredOrder:
        typeof e.featuredOrder === "number" ? e.featuredOrder : null,
    };
  }
}
