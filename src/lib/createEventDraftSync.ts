import type { CreateEventFormData } from "@/contexts/CreateEventContext";
import {
  parseCoordinate,
  roundCoordinate,
  buildGoogleMapsLinkFromCoordinates,
} from "@/utils/googleMapsGeo";
import { adminService, organizerService } from "@/services";
import type { Event } from "@/interfaces/event";
import { organizerNewEventClientPage } from "@/lib/organizerAudit";
import {
  clearRegulationPdfDraft,
  loadRegulationPdfDraft,
} from "@/lib/createEventWizardPersistence";
import {
  dataUrlToFile,
  getOrganizerAccessToken,
  getOrganizerApiUrl,
  uploadOrganizerImage,
} from "@/lib/uploadOrganizerImage";

async function uploadPdfFileToApi(file: File): Promise<string> {
  const apiUrl = getOrganizerApiUrl();
  const token = getOrganizerAccessToken();
  if (!token) {
    throw new Error("Sessão expirada. Faça login novamente.");
  }

  const formDataUpload = new FormData();
  formDataUpload.append("file", file);

  const response = await fetch(`${apiUrl}/api/v1/upload/pdf`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formDataUpload,
  });

  let result: Record<string, unknown> = {};
  try {
    const text = await response.text();
    result = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    result = {};
  }

  if (!response.ok) {
    throw new Error(
      (result.message as string) ||
      ((result.error as { message?: string })?.message as string) ||
      "Erro ao fazer upload do PDF",
    );
  }

  const fileUrl =
    (result.url as string) ||
    (result.fileUrl as string) ||
    ((result.data as Record<string, unknown>)?.url as string) ||
    ((result.data as Record<string, unknown>)?.fileUrl as string);

  if (!fileUrl) {
    throw new Error("Resposta do servidor inválida — URL do PDF não encontrada");
  }

  return fileUrl.startsWith("http")
    ? fileUrl
    : `${apiUrl}${fileUrl.startsWith("/") ? "" : "/"}${fileUrl}`;
}

/**
 * Corpo de criação/atualização alinhado à página de informações.
 * `regulationUrlForCreate` só URLs remotas já conhecidas (não data URL).
 */
/**
 * Junta data (`YYYY-MM-DD`) + hora (`HH:mm`) do form num instante ISO.
 *
 * Wall-clock do organizador vira UTC EXPLÍCITO (`Z`). Sem o `Z`, o backend faz
 * `new Date("2026-07-05T20:00:00")` e interpreta no fuso LOCAL do servidor — num
 * servidor em America/Sao_Paulo (ex.: ambiente local) isso desloca +3h no save
 * (20:00 vira 23:00Z). Com `Z` o instante é sempre o wall-clock digitado (20:00Z),
 * determinístico em qualquer fuso, e casa com a exibição/hidratação (que leem UTC).
 *
 * Compartilhado entre o corpo de criação e a PRÉVIA do banner — o card lê os
 * mesmos campos ISO do `Event`, então a prévia precisa compor igual ao save.
 */
export function composeRegistrationDateTime(
  date?: string,
  time?: string,
): string | undefined {
  const d = date?.trim();
  if (!d) return undefined;
  const t = (time?.trim() || "00:00").slice(0, 5);
  return `${d}T${t}:00.000Z`;
}

export function buildCreateEventBodyFromForm(
  formData: CreateEventFormData,
  regulationUrlForCreate?: string | null,
): Record<string, unknown> {
  const registrationStartDateTime = composeRegistrationDateTime(
    formData.registrationStartDate,
    formData.registrationStartTime,
  );
  const registrationEndDateTime = composeRegistrationDateTime(
    formData.registrationEndDate,
    formData.registrationEndTime,
  );

  const eventData: Record<string, unknown> = {
    name: formData.name.trim(),
    // Mesma composição wall-clock → UTC explícito das datas de inscrição. Sem
    // horário escolhido vale 00:00 — idêntico ao que o backend gravava quando
    // recebia só `YYYY-MM-DD`, então eventos antigos não mudam ao re-salvar.
    eventDate:
      composeRegistrationDateTime(formData.eventDate, formData.eventTime) ??
      formData.eventDate,
    country: "BR",
    // `location` (endereço cru legado) exigido não-vazio pela publicação. Como o
    // logradouro pode faltar em POIs/praças/áreas sem número, caímos no nome/
    // endereço do local (locationName) — assim a publicação não falha por falta
    // de rua e o card/e-mail/PDF (que usam locationName) seguem inalterados.
    location:
      (formData.street ?? "").trim() || (formData.locationName ?? "").trim(),
    city: (formData.city ?? "").trim(),
    state: (formData.state ?? "").trim(),
  };

  if ((formData.cep ?? "").trim()) {
    eventData.zipCode = formData.cep.trim();
  }
  if ((formData.neighborhood ?? "").trim()) {
    eventData.neighborhood = formData.neighborhood.trim();
  }
  // Local do evento: a fonte de verdade é a SELEÇÃO NO MAPA (coordenadas). Quando
  // presentes, enviamos lat/lng estruturados E derivamos um `googleMapsLink`
  // canônico (query=lat,lng) — assim o consumo público existente (EventMap/embed,
  // que lê o param `query`) segue funcionando sem qualquer mudança de leitura.
  // Fallback: eventos legados que ainda só têm o link mantêm o link cru.
  const lat = parseCoordinate(formData.latitude);
  const lng = parseCoordinate(formData.longitude);
  if (lat !== null && lng !== null) {
    eventData.latitude = roundCoordinate(lat);
    eventData.longitude = roundCoordinate(lng);
    const derivedLink = buildGoogleMapsLinkFromCoordinates(lat, lng);
    if (derivedLink) eventData.googleMapsLink = derivedLink;
  } else if (formData.googleMapsLink) {
    eventData.googleMapsLink = formData.googleMapsLink;
  }
  if ((formData.locationName ?? "").trim()) {
    eventData.locationName = formData.locationName.trim();
  }
  if (registrationStartDateTime) {
    eventData.registrationStartDate = registrationStartDateTime;
  }
  if (registrationEndDateTime) {
    eventData.registrationEndDate = registrationEndDateTime;
  }
  const reg = regulationUrlForCreate?.trim();
  if (reg && !reg.startsWith("data:")) {
    eventData.regulationUrl = reg;
  } else if (formData.regulationRemoved) {
    // Lixeira no PDF já salvo: apaga do evento. Só com a marcação explícita — sem PDF
    // no form o campo continua omitido (nunca apaga por acidente em outro save).
    eventData.regulationUrl = null;
  }

  // Opção avançada da etapa de informações. Enviada sempre (e não só quando
  // true) para que desmarcar no wizard também persista no rascunho já criado.
  eventData.emergencyContactRequired = !!formData.emergencyContactRequired;
  eventData.allowMultipleTicketsPerCpf = !!formData.allowMultipleTicketsPerCpf;

  // Vagas do evento: string no form. "" (ou 0) → `null` (ilimitado / limpa o teto,
  // semântica de PATCH). Número válido → inteiro. NÃO enviar 0 (backend exige @Min(1)).
  const maxP = (formData.maxParticipants ?? "").toString().trim();
  const maxPNum = maxP ? Number(maxP) : null;
  eventData.maxParticipants =
    maxPNum && Number.isFinite(maxPNum) && maxPNum > 0 ? Math.floor(maxPNum) : null;

  eventData.contactEmail = formData.contactEmail?.trim() || null;
  eventData.instagram = formData.instagram?.trim() || null;
  eventData.facebook = formData.facebook?.trim() || null;
  eventData.youtube = formData.youtube?.trim() || null;
  eventData.tiktok = formData.tiktok?.trim() || null;
  eventData.website = formData.website?.trim() || null;

  return eventData;
}

/**
 * POST do evento. Com `organizationId` (wizard aberto pelo admin) cria na
 * organização escolhida; sem ele, na organização do usuário logado.
 */
export function createEventFromForm(
  formData: Pick<CreateEventFormData, "organizationId">,
  body: Record<string, unknown>,
): Promise<Event> {
  const data = body as unknown as Parameters<typeof organizerService.createEvent>[0];
  return formData.organizationId
    ? adminService.createEventForOrganization(formData.organizationId, data)
    : organizerService.createEvent(data);
}

/**
 * Primeira persistência no servidor: cria o evento e envia regulamento (rascunho),
 * banner e card quando ainda estão como data URL no formulário.
 */
export async function ensureCreateEventSyncedFromDraft(options: {
  formData: CreateEventFormData;
  updateFormData: (patch: Partial<CreateEventFormData>) => void;
}): Promise<string> {
  const { formData, updateFormData } = options;
  const existingId = formData.createdEventId?.trim();
  if (existingId) {
    return existingId;
  }

  const pdfDraft = loadRegulationPdfDraft();
  const regRemote = formData.regulationUrl?.trim() || "";
  const regulationForCreate =
    !pdfDraft && regRemote && !regRemote.startsWith("data:")
      ? regRemote
      : undefined;

  const eventData = buildCreateEventBodyFromForm(
    formData,
    regulationForCreate,
  );

  const event = await createEventFromForm(formData, eventData);
  const id = event.id;
  updateFormData({ createdEventId: id });

  let nextRegulation = formData.regulationUrl || "";
  if (pdfDraft?.dataUrl) {
    const file = dataUrlToFile(
      pdfDraft.dataUrl,
      pdfDraft.fileName || "regulamento.pdf",
    );
    const url = await uploadPdfFileToApi(file);
    nextRegulation = url;
    clearRegulationPdfDraft();
    await organizerService.updateEvent(
      id,
      { regulationUrl: url } as Parameters<
        typeof organizerService.updateEvent
      >[1],
      { clientPage: organizerNewEventClientPage("information") },
    );
    updateFormData({ regulationUrl: url });
  }

  // Banner/card: ANEXA ao evento recém-criado independentemente do formato.
  // `data:` (ainda não subiu) → sobe e anexa; URL REMOTA (subiu ANTES do evento
  // existir, via onBannerUploaded sem createdEventId) → só anexa. Antes só o caso
  // `data:` era persistido, então um banner/card enviado antes da criação do
  // evento não era anexado a nada e "sumia" (no rascunho e no fluxo do admin).
  let bannerUrl = (formData.bannerUrl || "").trim();
  if (bannerUrl) {
    if (bannerUrl.startsWith("data:")) {
      const file = dataUrlToFile(bannerUrl, "banner.jpg");
      bannerUrl = await uploadOrganizerImage(file);
    }
    await organizerService.updateEvent(
      id,
      { bannerUrl },
      { clientPage: organizerNewEventClientPage("banner") },
    );
    updateFormData({ bannerUrl });
  }

  return id;
}
